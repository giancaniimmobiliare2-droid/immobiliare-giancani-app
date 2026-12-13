const VP_MONITOR_URL =
  'https://script.google.com/macros/s/AKfycbwTAyOTWpm3mNGX-DAWbZ7XOtrog52md5-P_jUEHoEhsoXCrJGj_bLClOiDvo5FKUbpWg/exec';

let cachedItems = [];
let cachedClienti = [];

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formattaCardPubblicazioneVenditore(item) {
  const imgBlock = item.linkImmagine
    ? `<a href="${esc(item.linkImmagine)}" target="_blank" rel="noopener" style="display:block; margin:8px 0;">` +
      `<img src="${esc(item.linkImmagine)}" alt="Grafica storia venditore" style="width:100%; max-height:260px; object-fit:contain; border-radius:10px; background:#0f172a;"></a>`
    : '';
  return (
    `<div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:14px; padding:14px; box-shadow:0 4px 12px rgba(15,23,42,0.05);">` +
    `<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">` +
    `<div><strong style="font-size:15px; color:#0f172a;">${esc(item.nomeCliente || item.username)}</strong>` +
    `<div style="font-size:11.5px; color:#64748b;">@${esc(item.username)} • Rif: ${esc(item.idImmobile)}</div></div>` +
    `<span style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; padding:3px 9px; border-radius:999px; font-size:11px; font-weight:800;">${esc(item.stileGrafica)}</span>` +
    `</div>` +
    `<div style="font-size:12.5px; color:#1e293b; margin-top:6px;">📍 <strong>${esc(item.indirizzo)}</strong></div>` +
    `<div style="font-size:11px; color:#64748b; margin-top:2px;">🕒 ${esc(item.timestamp)}</div>` +
    imgBlock +
    `<div style="font-size:12px; color:#334155; background:#f8fafc; border-radius:8px; padding:8px; margin-top:6px;">${esc(item.descrizioneF)}</div>` +
    `<div style="display:flex; flex-direction:column; gap:3px; font-size:11.5px; margin-top:8px; color:#0f172a;">` +
    `<span>📘 <strong>Facebook:</strong> ${esc(item.statoFb)}</span>` +
    `<span>📸 <strong>Instagram:</strong> ${esc(item.statoIg)}</span>` +
    `<span>🧵 <strong>Threads:</strong> ${esc(item.statoThreads)}</span>` +
    `</div>` +
    `<div style="font-size:11px; font-weight:800; color:#b45309; margin-top:8px;">— Immobiliare Giancani</div>` +
    `</div>`
  );
}

function renderPubblicazioniVenditori() {
  const grid = document.getElementById('pvPubblicazioniGrid');
  const clientiWrap = document.getElementById('pvClientiStatoGrid');
  const filterInp = document.getElementById('pvFilterInput');
  const q = String(filterInp?.value || '').trim().toLowerCase();

  if (clientiWrap) {
    if (!cachedClienti.length) {
      clientiWrap.innerHTML = '<div style="font-size:12px; color:#64748b;">Nessun cliente configurato in LOGIN_VENDITORI.</div>';
    } else {
      clientiWrap.innerHTML = cachedClienti
        .map((c, idx) => {
          const can = c.cooldown && c.cooldown.canPublish;
          const isAttivo = String(c.attivo || 'SI').toUpperCase() !== 'NO';
          const badge = !isAttivo
            ? '<span style="color:#b91c1c; font-weight:800;">⛔ Sospeso</span>'
            : (can
              ? '<span style="color:#059669; font-weight:800;">🟢 Libero</span>'
              : '<span style="color:#dc2626; font-weight:800;">⏳ Pausa 4h</span>');
          const mailInfo = c.email ? ` • 📧 ${esc(c.email)}` : '';
          return (
            `<div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:9px 11px; font-size:12px;">` +
            `<div style="display:flex; justify-content:space-between; gap:6px;"><strong>${esc(c.nomeCliente || c.username)}</strong>${badge}</div>` +
            `<div style="color:#475569; font-size:11px; margin-top:2px;">User: <code>${esc(c.username)}</code> • Pass: <code>${esc(c.password || '—')}</code></div>` +
            `<div style="color:#475569; font-size:11px;">${esc(c.idImmobile)} • ${esc(c.superficie)}${mailInfo}</div>` +
            `<div style="color:#64748b; font-size:11px;">${esc(c.indirizzo)}</div>` +
            `<button type="button" class="btn btn-outline btn-sm" data-pv-edit-idx="${idx}" style="margin-top:6px; width:100%; font-size:11px; padding:5px 8px;">✏️ Modifica Login / Password / Email</button>` +
            `</div>`
          );
        })
        .join('');
      clientiWrap.querySelectorAll('[data-pv-edit-idx]').forEach((btn) => {
        btn.onclick = () => apriPannelloModificaCredenziali(Number(btn.dataset.pvEditIdx));
      });
    }
  }

  if (!grid) return;
  const filtered = cachedItems.filter((it) => {
    if (!q) return true;
    return [it.nomeCliente, it.username, it.idImmobile, it.indirizzo, it.stileGrafica]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  if (!filtered.length) {
    grid.innerHTML = '<div style="grid-column:1/-1; font-size:13px; color:#64748b; padding:12px;">Nessuna pubblicazione trovata al momento.</div>';
    return;
  }

  grid.innerHTML = filtered.map(formattaCardPubblicazioneVenditore).join('');
}

export async function caricaOpzioniImmobiliPerIncrocio() {
  const selImm = document.getElementById('pvSelectImmobile');
  const selDir = document.getElementById('pvSelectDriveFolder');
  try {
    const [rImm, rDir] = await Promise.all([
      fetch(`${VP_MONITOR_URL}?action=get_elenco_immobili&ts=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
      fetch(`${VP_MONITOR_URL}?action=get_drive_folders&ts=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null)
    ]);
    if (selImm && rImm && Array.isArray(rImm.immobili)) {
      selImm.innerHTML = '<option value="">-- Seleziona Immobile Sheet --</option>';
      rImm.immobili
        .filter((x) => x.tabName && x.tabName !== 'REPORT_48H_BOT')
        .forEach((imm) => {
          const opt = document.createElement('option');
          opt.value = imm.tabName;
          opt.textContent = `${imm.nome || imm.tabName} (${imm.totFoto || 0} foto)`;
          selImm.appendChild(opt);
        });
    }
    if (selDir) {
      const folders = Array.isArray(rDir) ? rDir : (rDir && Array.isArray(rDir.folders) ? rDir.folders : []);
      selDir.innerHTML = '<option value="">(Opzionale) Cartella Drive extra</option>';
      folders.forEach((f) => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.cleanName || f.name;
        selDir.appendChild(opt);
      });
    }
  } catch (e) {}
}

function apriPannelloModificaCredenziali(idx) {
  const c = cachedClienti[idx];
  const panel = document.getElementById('pvEditLoginPanel');
  if (!c || !panel) return;
  document.getElementById('pvEditOldUser').value = c.username || '';
  document.getElementById('pvEditIdImmobile').value = c.idImmobile || '';
  document.getElementById('pvEditNome').value = c.nomeCliente || '';
  document.getElementById('pvEditUser').value = c.username || '';
  document.getElementById('pvEditPass').value = c.password || '';
  document.getElementById('pvEditEmail').value = c.email || '';
  document.getElementById('pvEditAttivo').value = String(c.attivo || 'SI').toUpperCase() === 'NO' ? 'NO' : 'SI';
  document.getElementById('pvEditSendEmail').checked = true;
  document.getElementById('pvEditSubTitle').textContent = `Account @${c.username} • Immobile: ${c.indirizzo || c.idImmobile}`;
  const msg = document.getElementById('pvEditMsg');
  if (msg) msg.textContent = '';
  panel.style.display = 'block';
  panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function salvaModificaCredenzialiVenditore(apiUrl, payload, statusEl, onSaved) {
  try {
    if (statusEl) {
      statusEl.style.color = '#334155';
      statusEl.textContent = '⏳ Salvataggio credenziali ed invio email in corso...';
    }
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'venditore_aggiorna_credenziali', ...payload })
    });
    const data = await response.json();
    if (!data || !data.ok) {
      if (statusEl) {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = '❌ ' + ((data && data.error) || 'Errore durante il salvataggio delle credenziali.');
      }
      return false;
    }
    if (statusEl) {
      if (payload.inviaEmail && !data.emailInviata && data.emailError) {
        statusEl.style.color = '#b45309';
        statusEl.textContent = `✅ Credenziali aggiornate per ${data.username}, ma invio email fallito: ${data.emailError}`;
      } else {
        statusEl.style.color = '#059669';
        statusEl.textContent = `✅ Credenziali aggiornate per ${data.username}! ${data.emailInviata ? '📧 Email inviata a ' + payload.emailCliente : '(Nessuna email inviata)'}`;
      }
    }
    if (onSaved) await onSaved();
    return true;
  } catch (err) {
    if (statusEl) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = '❌ Errore rete: ' + err.message;
    }
    return false;
  }
}

export async function incrociaVenditoreConImmobile() {
  const username = (document.getElementById('pvNewUser')?.value || '').trim();
  const password = (document.getElementById('pvNewPass')?.value || '').trim();
  const nomeCliente = (document.getElementById('pvNewNome')?.value || '').trim();
  const emailCliente = (document.getElementById('pvNewEmail')?.value || '').trim();
  const inviaEmail = Boolean(document.getElementById('pvNewSendMail')?.checked);
  const idImmobile = (document.getElementById('pvSelectImmobile')?.value || '').trim();
  const cartellaDriveId = (document.getElementById('pvSelectDriveFolder')?.value || '').trim();
  const msgEl = document.getElementById('pvIncrociaMsg');

  if (!username || !password || !idImmobile) {
    if (msgEl) {
      msgEl.style.color = '#dc2626';
      msgEl.textContent = 'Compila Username, Password e scegli un Immobile.';
    }
    return;
  }

  if (msgEl) {
    msgEl.style.color = '#334155';
    msgEl.textContent = 'Salvataggio incrocio in corso...';
  }

  try {
    const res = await fetch(VP_MONITOR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'venditore_incrocia_immobile',
        username,
        password,
        nomeCliente,
        emailCliente,
        inviaEmail,
        idImmobile,
        cartellaDriveId
      })
    });
    const data = await res.json();
    if (!data || !data.ok) {
      if (msgEl) {
        msgEl.style.color = '#dc2626';
        msgEl.textContent = (data && data.error) || 'Errore incrocio';
      }
      return;
    }
    if (msgEl) {
      msgEl.style.color = '#059669';
      const mailTxt = data.emailInviata ? ` • 📧 Email inviata a ${emailCliente}` : '';
      msgEl.textContent = `✅ Collegato "${data.username}" -> ${data.indirizzo} (${data.mediaCount} foto/video)${mailTxt}!`;
    }
    await caricaPubblicazioniVenditori();
  } catch (err) {
    if (msgEl) {
      msgEl.style.color = '#dc2626';
      msgEl.textContent = 'Errore rete: ' + err.message;
    }
  }
}

export async function caricaPubblicazioniVenditori() {
  const statusEl = document.getElementById('pvStatusLabel');
  const sheetBtn = document.getElementById('pvBtnOpenSheet');
  if (statusEl) statusEl.textContent = 'Aggiornamento pubblicazioni da Log Clienti Immobiliare...';
  const selImm = document.getElementById('pvSelectImmobile');
  if (selImm && selImm.options.length <= 1) caricaOpzioniImmobiliPerIncrocio();

  try {
    const res = await fetch(`${VP_MONITOR_URL}?action=venditore_portale_pubblicazioni&ts=${Date.now()}`, {
      cache: 'no-store'
    });
    const data = await res.json();
    if (!data || !data.ok) {
      if (statusEl) statusEl.textContent = 'Errore lettura: ' + ((data && data.error) || 'risposta non valida');
      return;
    }
    cachedItems = Array.isArray(data.items) ? data.items : [];
    cachedClienti = Array.isArray(data.clienti) ? data.clienti : [];
    if (sheetBtn && data.sheetUrl) sheetBtn.href = data.sheetUrl;
    if (statusEl) {
      statusEl.innerHTML = `✅ <strong>${cachedItems.length} pubblicazioni</strong> • <strong>${cachedClienti.length} account venditori</strong> — Immobiliare Giancani`;
    }
    renderPubblicazioniVenditori();
  } catch (err) {
    if (statusEl) statusEl.textContent = 'Errore rete: ' + err.message;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const btnRef = document.getElementById('pvBtnRefresh');
  const filterInp = document.getElementById('pvFilterInput');
  const btnIncr = document.getElementById('pvBtnIncrocia');
  const btnSaveCreds = document.getElementById('btnPvSaveCreds');
  const btnCancelCreds = document.getElementById('btnPvCancelCreds');

  if (btnRef) btnRef.addEventListener('click', () => caricaPubblicazioniVenditori());
  if (filterInp) filterInp.addEventListener('input', () => renderPubblicazioniVenditori());
  if (btnIncr) btnIncr.addEventListener('click', () => incrociaVenditoreConImmobile());
  if (btnCancelCreds) {
    btnCancelCreds.addEventListener('click', () => {
      const p = document.getElementById('pvEditLoginPanel');
      if (p) p.style.display = 'none';
    });
  }
  if (btnSaveCreds) {
    btnSaveCreds.addEventListener('click', async () => {
      const oldUsername = (document.getElementById('pvEditOldUser')?.value || '').trim();
      const idImmobile = (document.getElementById('pvEditIdImmobile')?.value || '').trim();
      const newNomeCliente = (document.getElementById('pvEditNome')?.value || '').trim();
      const newUsername = (document.getElementById('pvEditUser')?.value || '').trim();
      const newPassword = (document.getElementById('pvEditPass')?.value || '').trim();
      const emailCliente = (document.getElementById('pvEditEmail')?.value || '').trim();
      const attivo = document.getElementById('pvEditAttivo')?.value || 'SI';
      const inviaEmail = Boolean(document.getElementById('pvEditSendEmail')?.checked);
      const statusEl = document.getElementById('pvEditMsg');

      if (!newUsername) {
        if (statusEl) { statusEl.style.color = '#dc2626'; statusEl.textContent = 'Inserisci lo Username.'; }
        return;
      }
      if (inviaEmail && (!emailCliente || !emailCliente.includes('@'))) {
        if (statusEl) { statusEl.style.color = '#dc2626'; statusEl.textContent = 'Inserisci un\'email valida del cliente oppure deseleziona l\'invio email.'; }
        return;
      }
      btnSaveCreds.disabled = true;
      try {
        const ok = await salvaModificaCredenzialiVenditore(
          VP_MONITOR_URL,
          { oldUsername, idImmobile, newUsername, newPassword, newNomeCliente, emailCliente, inviaEmail, attivo },
          statusEl,
          async () => { await caricaPubblicazioniVenditori(); }
        );
        if (ok) {
          document.getElementById('pvEditOldUser').value = newUsername;
        }
      } finally {
        btnSaveCreds.disabled = false;
      }
    });
  }
});
