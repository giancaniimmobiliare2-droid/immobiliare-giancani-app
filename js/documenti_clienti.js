(() => {
  'use strict';

  const DEPOSITI = [
    { key: 'whatsapp', label: 'WhatsApp', icon: '💬' },
    { key: 'drive', label: 'Drive', icon: '📁' },
    { key: 'email', label: 'Email', icon: '📧' },
    { key: 'google_foto', label: 'Google Foto', icon: '🖼️' },
    { key: 'altro', label: 'Altro', icon: '📦' },
    { key: 'carta', label: 'Carta', icon: '📄' }
  ];

  let clientiList = [];
  let selectedCliente = null;
  let docsState = [];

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

  function renderSelectClienti() {
    const sel = document.getElementById('docCliSelect');
    if (!sel) return;
    const prevId = selectedCliente?.clienteId || '';
    sel.innerHTML = '<option value="">— Seleziona un Cliente / Immobile —</option>' +
      clientiList.map((c) => {
        const label = `${c.nome}${c.telefono ? ' • ' + c.telefono : ''}${c.immobile ? ' (' + c.immobile + ')' : ''}`;
        return `<option value="${esc(c.clienteId)}" ${c.clienteId === prevId ? 'selected' : ''}>${esc(label)}</option>`;
      }).join('');
  }

  function svgDottorino(isParty) {
    let s = '<svg viewBox="0 0 84 84" style="width:60px;height:60px;flex-shrink:0;" aria-hidden="true">';
    s += '<path d="M14 84 L14 48 Q14 32 42 32 Q70 32 70 48 L70 84 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>';
    s += '<path d="M30 34 L42 54 L54 34" fill="none" stroke="#64748b" stroke-width="2.2"/>';
    s += '<circle cx="30" cy="34" r="3" fill="#1e293b"/><circle cx="54" cy="34" r="3" fill="#1e293b"/>';
    s += '<circle cx="42" cy="22" r="16" fill="#fed7aa" stroke="#ea580c" stroke-width="1.5"/>';
    if (isParty) {
      s += '<circle cx="37" cy="19" r="2.8" fill="#0f172a"/><circle cx="47" cy="19" r="2.8" fill="#0f172a"/>';
      s += '<path d="M34 26 Q42 36 50 26" fill="none" stroke="#047857" stroke-width="2.6" stroke-linecap="round"/>';
      s += '<circle cx="11" cy="12" r="3" fill="#ec4899"/><circle cx="73" cy="10" r="3" fill="#2563eb"/>';
      s += '<circle cx="10" cy="30" r="3" fill="#10b981"/><circle cx="74" cy="29" r="3" fill="#f59e0b"/>';
    } else {
      s += '<circle cx="37" cy="20" r="2.6" fill="#0f172a"/><circle cx="47" cy="20" r="2.6" fill="#0f172a"/>';
      s += '<path d="M33 15 L40 17 M51 15 L44 17" stroke="#451a03" stroke-width="1.8" stroke-linecap="round"/>';
      s += '<path d="M35 30 Q42 23 49 30" fill="none" stroke="#991b1b" stroke-width="2.4" stroke-linecap="round"/>';
      s += '<path d="M51 22 Q53 26 51 28 Q49 26 51 22 Z" fill="#38bdf8"/>';
      s += '<text x="60" y="54" font-size="18">👉</text>';
    }
    return s + '</svg>';
  }

  function renderDottorinoDoc() {
    const box = document.getElementById('docCliDoctorBox');
    if (!box) return;
    if (!selectedCliente || !docsState.length) { box.innerHTML = ''; return; }
    const mancanti = docsState.filter((d) => !d.presente);
    if (mancanti.length === 0) {
      box.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;background:linear-gradient(135deg,#ecfdf5,#d1fae5);border:2px solid #10b981;border-radius:14px;padding:10px 12px;">
          ${svgDottorino(true)}
          <div>
            <strong style="color:#065f46;font-size:13.5px;">🎉 EVVIVA! Festa del Dottorino!</strong>
            <div style="font-size:12px;color:#047857;margin-top:2px;">Tutti i documenti di ${esc(selectedCliente.nome)} sono in linea! — Immobiliare Giancani</div>
          </div>
        </div>
      `;
    } else {
      const nomi = mancanti.map((d) => `<strong>${esc(d.nome)}</strong>`).join(', ');
      box.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;background:linear-gradient(135deg,#fff1f2,#ffe4e6);border:2px solid #f43f5e;border-radius:14px;padding:10px 12px;">
          ${svgDottorino(false)}
          <div>
            <strong style="color:#be123c;font-size:13px;">😢 Il Dottorino è triste — Manca questo:</strong>
            <div style="font-size:12px;color:#881337;margin-top:3px;line-height:1.4;">👉 ${nomi}</div>
          </div>
        </div>
      `;
    }
  }

  function renderDocsChecklist() {
    const wrap = document.getElementById('docCliChecklistWrap');
    const prog = document.getElementById('docCliProgress');
    if (!wrap) return;
    if (!selectedCliente) {
      renderDottorinoDoc();
      wrap.innerHTML = '<div class="muted" style="text-align:center;padding:16px;">Seleziona un cliente sopra o creane uno nuovo per gestire i documenti e i depositi. — Immobiliare Giancani</div>';
      if (prog) prog.textContent = '0 / 6';
      return;
    }

    renderDottorinoDoc();
    const doneCount = docsState.filter((d) => d.presente).length;
    if (prog) prog.textContent = `${doneCount} / ${docsState.length} pronti`;

    wrap.innerHTML = docsState.map((d, idx) => {
      const depsHtml = DEPOSITI.map((dep) => {
        const active = !!(d.depositi && d.depositi[dep.key]);
        return `<button type="button" data-doc-dep="${idx}:${dep.key}" style="padding:6px 9px;border-radius:10px;border:1.5px solid ${active ? '#0f766e' : '#cbd5e1'};background:${active ? '#ccfbf1' : '#fff'};color:${active ? '#0f766e' : '#475569'};font-size:11.5px;font-weight:${active ? '800' : '600'};cursor:pointer;">${dep.icon} ${dep.label}${active ? ' ✓' : ''}</button>`;
      }).join('');

      return `
        <div style="border:1.5px solid ${d.presente ? '#10b981' : '#e2e8f0'};background:${d.presente ? '#f0fdf4' : '#fff'};border-radius:12px;padding:10px;margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <div>
              <strong style="font-size:13px;color:#0f172a;">${esc(d.nome)}</strong>
              <div style="font-size:11px;color:#64748b;">${esc(d.desc)}</div>
            </div>
            <button type="button" data-doc-toggle="${idx}" style="padding:5px 10px;border-radius:999px;border:none;background:${d.presente ? '#15803d' : '#e2e8f0'};color:${d.presente ? '#fff' : '#334155'};font-size:11.5px;font-weight:800;cursor:pointer;">
              ${d.presente ? '✅ Depositato' : '⏳ Mancante'}
            </button>
          </div>
          <div style="font-size:10.5px;font-weight:700;color:#475569;margin-bottom:5px;">Dove è depositato (clicca per spuntare — il cliente vede solo il logo in app):</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">${depsHtml}</div>
          ${d.aggiornatoIl ? `<div style="font-size:10px;color:#64748b;margin-top:5px;">Aggiornato: ${esc(d.aggiornatoIl)}</div>` : ''}
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('[data-doc-toggle]').forEach((btn) => {
      btn.onclick = () => salvaDoc(Number(btn.dataset.docToggle), null);
    });
    wrap.querySelectorAll('[data-doc-dep]').forEach((btn) => {
      btn.onclick = () => {
        const [idxStr, depKey] = btn.dataset.docDep.split(':');
        salvaDoc(Number(idxStr), depKey);
      };
    });
  }

  async function salvaDoc(idx, depKey) {
    const d = docsState[idx];
    if (!d || !selectedCliente) return;
    if (depKey) {
      d.depositi[depKey] = !d.depositi[depKey];
      const hasAny = Object.values(d.depositi).some(Boolean);
      if (hasAny) d.presente = true;
    } else {
      d.presente = !d.presente;
    }
    renderDocsChecklist();
    const stEl = document.getElementById('docCliStatus');
    if (stEl) { stEl.style.color = '#1d4ed8'; stEl.textContent = '⏳ Salvataggio su Sheet...'; }
    try {
      const res = await callRpc('salvaChecklistDocumentoCliente', [{
        clienteId: selectedCliente.clienteId,
        nome: selectedCliente.nome,
        telefono: selectedCliente.telefono,
        immobile: selectedCliente.immobile,
        docId: d.id,
        docNome: d.nome,
        presente: d.presente,
        depositi: d.depositi
      }]);
      if (res && res.aggiornatoIl) d.aggiornatoIl = res.aggiornatoIl;
      renderDocsChecklist();
      if (stEl) { stEl.style.color = '#059669'; stEl.textContent = '✅ Salvato sullo Sheet condiviso! — Immobiliare Giancani'; }
    } catch (e) {
      if (stEl) { stEl.style.color = '#dc2626'; stEl.textContent = '❌ Errore salvataggio: ' + (e.message || e); }
    }
  }

  async function caricaChecklistCliente(cli) {
    selectedCliente = cli;
    const stEl = document.getElementById('docCliStatus');
    if (!cli) { docsState = []; renderDocsChecklist(); return; }
    if (stEl) { stEl.style.color = '#1d4ed8'; stEl.textContent = `⏳ Caricamento documenti per ${cli.nome}...`; }
    try {
      const res = await callRpc('leggiChecklistDocumentiCliente', [cli.clienteId, cli.telefono || cli.nome]);
      docsState = Array.isArray(res?.docs) ? res.docs : [];
      renderDocsChecklist();
      if (stEl) { stEl.style.color = '#059669'; stEl.textContent = `✅ Checklist sincronizzata per ${cli.nome} — Immobiliare Giancani`; }
    } catch (e) {
      if (stEl) { stEl.style.color = '#dc2626'; stEl.textContent = '❌ Errore caricamento: ' + (e.message || e); }
    }
  }

  async function caricaListaClienti() {
    const stEl = document.getElementById('docCliStatus');
    if (stEl) { stEl.style.color = '#1d4ed8'; stEl.textContent = '⏳ Caricamento clienti dallo Sheet...'; }
    try {
      const res = await callRpc('listaClientiChecklistDocumenti', []);
      clientiList = Array.isArray(res?.clienti) ? res.clienti : [];
      renderSelectClienti();
      if (stEl) { stEl.style.color = '#059669'; stEl.textContent = `✅ ${clientiList.length} clienti pronti`; }
    } catch (e) {
      if (stEl) { stEl.style.color = '#dc2626'; stEl.textContent = '❌ Errore lista clienti: ' + (e.message || e); }
    }
  }

  let wired = false;
  window.initDocClientiChecklist = function () {
    if (!wired) {
      wired = true;
      document.getElementById('docCliSelect')?.addEventListener('change', (e) => {
        const cid = e.target.value;
        const found = clientiList.find((c) => c.clienteId === cid) || null;
        caricaChecklistCliente(found);
      });
      document.getElementById('btnDocCliRefresh')?.addEventListener('click', caricaListaClienti);
      document.getElementById('btnDocCliAdd')?.addEventListener('click', () => {
        const nome = (document.getElementById('docCliNewNome')?.value || '').trim();
        const tel = (document.getElementById('docCliNewTel')?.value || '').replace(/\D/g, '');
        const imm = (document.getElementById('docCliNewImmobile')?.value || '').trim();
        if (!nome && !tel) { alert('Inserisci almeno Nome o Telefono del cliente.'); return; }
        const cid = tel.length >= 8 ? ('TEL_' + tel.slice(-9)) : ('NOM_' + nome.toUpperCase().replace(/[^A-Z0-9]/g, '_').substring(0, 32));
        const nuovo = { clienteId: cid, nome: nome || ('Cliente ' + tel), telefono: tel, immobile: imm };
        if (!clientiList.some((c) => c.clienteId === cid)) clientiList.unshift(nuovo);
        renderSelectClienti();
        const sel = document.getElementById('docCliSelect');
        if (sel) sel.value = cid;
        caricaChecklistCliente(nuovo);
      });
    }
    if (!clientiList.length) caricaListaClienti();
    else renderDocsChecklist();
  };
})();
