const VP_MONITOR_URL =
  'https://script.google.com/macros/s/AKfycbwTAyOTWpm3mNGX-DAWbZ7XOtrog52md5-P_jUEHoEhsoXCrJGj_bLClOiDvo5FKUbpWg/exec';
const VP_LIVE_EDIT_URL =
  'https://script.google.com/macros/s/AKfycbwEeH82YCSoOc-KRZx6pSQa_k3Kb5i252_Ajljlo20IOBinGiqA1E0ZE_2gKljHpLu3/exec';

if (typeof window !== 'undefined') {
  window.vpPostApi = window.vpPostApi || (async (payload) => {
    const resp = await fetch(VP_MONITOR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload || {})
    });
    return resp.json();
  });
  window.mostraToast = window.mostraToast || ((msg) => {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = String(msg || '');
    t.classList.add('show');
    clearTimeout(window.__toastTimerPv);
    window.__toastTimerPv = setTimeout(() => t.classList.remove('show'), 2800);
  });
  window.vpOpenInAppBrowser = window.vpOpenInAppBrowser || ((url, title = 'Anteprima') => {
    const modal = document.getElementById('modalDocViewer');
    const frame = document.getElementById('docViewerIframe');
    const tEl = document.getElementById('docViewerTitle');
    const ext = document.getElementById('docViewerExtLink');
    if (modal && frame) {
      if (tEl) tEl.textContent = title;
      if (ext) ext.href = url;
      frame.src = url;
      modal.classList.remove('hidden');
    } else if (url) {
      window.open(url, '_blank');
    }
  });
}

let cachedItems = [];
let cachedClienti = [];
let cachedImmobiliSheet = [];

export function selezionaPvSubTab(sub = 'invito') {
  const target = sub === 'monitor' ? 'monitor' : 'invito';
  document.querySelectorAll('#pvSubNav [data-pv-sub]').forEach((b) => {
    b.classList.toggle('active', b.dataset.pvSub === target);
  });
  const invSec = document.getElementById('pvInvitoSection');
  const monSec = document.getElementById('pvMonitorSection');
  if (invSec) invSec.style.display = target === 'invito' ? 'block' : 'none';
  if (monSec) monSec.style.display = target === 'monitor' ? 'block' : 'none';
}

function suggerisciCredenzialiDaImmobile(immLabel = '', nomeProp = '') {
  const baseRaw = String(nomeProp || immLabel || 'venditore')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20) || 'venditore';
  const username = baseRaw.length >= 4 ? baseRaw : `${baseRaw}_casa`;
  const password = `giancani${Math.floor(1000 + Math.random() * 9000)}`;
  return { username, password };
}

function costruisciTestoInvitoVenditore({ nomeVenditore, immobileLabel, prezzo, superficie, username, password, linkSito }) {
  const link = String(linkSito || 'https://www.immobiliaregiancani.it/app-venditori/').trim();
  const supNorm = String(superficie || '')
    .replace(/\b(\d+(?:[.,]\d+)?)\s*(?:m\s*²|m2|mq\.?|MQ\.?)\b/gi, '$1 metri quadri')
    .replace(/\b(?:mq\.?|m²|m2)\b/gi, 'metri quadri')
    .trim();
  const saluto = nomeVenditore ? `Gentile ${nomeVenditore},` : 'Gentile Cliente,';
  const infoArr = [prezzo ? `Prezzo: ${prezzo}` : '', supNorm ? `Superficie: ${supNorm}` : ''].filter(Boolean);
  const infoStr = infoArr.length ? `\n${infoArr.join(' • ')}` : '';
  return [
    saluto,
    `ti invitiamo a iscriverti e accedere alla nostra App ufficiale "Vendi Con Giancani Immo" per promuovere direttamente il tuo immobile sui nostri canali social (Facebook, Instagram e Threads)!`,
    ``,
    `🏠 Immobile caricato: ${immobileLabel || 'Immobile in agenzia'}${infoStr}`,
    ``,
    `📲 1. Scarica o apri l'App dal nostro sito internet:`,
    `${link}`,
    `(Accesso Web rapido: https://giancaniimmobiliare2-droid.github.io/area-venditori-pwa/)`,
    ``,
    `🔐 2. Accedi con le tue credenziali personali:`,
    `• Username: ${username}`,
    `• Password: ${password}`,
    ``,
    `Restiamo sempre a tua completa disposizione.`,
    ``,
    `— Immobiliare Giancani`
  ].join('\n');
}

function inviaInvitoWhatsApp(telefono, testo) {
  let telNorm = String(telefono || '').replace(/\D/g, '');
  if (telNorm.length === 10 && telNorm.startsWith('3')) telNorm = '39' + telNorm;
  if (window.GiancaniNative && typeof window.GiancaniNative.openWhatsAppShare === 'function') {
    window.GiancaniNative.openWhatsAppShare(telNorm, testo);
  } else {
    const url = telNorm
      ? `https://wa.me/${telNorm}?text=${encodeURIComponent(testo)}`
      : `https://wa.me/?text=${encodeURIComponent(testo)}`;
    window.open(url, '_blank');
  }
}

function copiaInvitoNegliAppunti(testo, statusEl) {
  const showOk = () => {
    if (!statusEl) return;
    statusEl.textContent = '✅ Testo invito copiato negli appunti!';
    statusEl.style.color = '#059669';
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(testo).then(showOk).catch(() => {
      const ta = document.createElement('textarea');
      ta.value = testo;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showOk();
    });
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = testo;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  showOk();
}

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
            `<div class="pv-client-card" data-pv-card-idx="${idx}" style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:9px 11px; font-size:12px; cursor:pointer;">` +
            `<div style="display:flex; justify-content:space-between; gap:6px;"><strong>👤 ${esc(c.nomeCliente || c.username)}</strong>${badge}</div>` +
            `<div style="color:#475569; font-size:11px; margin-top:2px;">User: <code>${esc(c.username)}</code> • Pass: <code>${esc(c.password || '—')}</code></div>` +
            `<div style="color:#475569; font-size:11px;">${esc(c.idImmobile)} • ${esc(c.superficie)}${mailInfo}</div>` +
            `<div style="color:#64748b; font-size:11px;">${esc(c.indirizzo)}</div>` +
            `<div style="display:flex; gap:5px; margin-top:6px; flex-wrap:wrap;">` +
            `<button type="button" class="btn btn-cyan btn-sm" data-pv-preview-idx="${idx}" style="flex:1.3; font-size:11px; padding:5px 6px;">👁️ Vedi come Cliente / Modifica</button>` +
            `<button type="button" class="btn btn-outline btn-sm" data-pv-edit-idx="${idx}" style="flex:1; font-size:11px; padding:5px 6px;">✏️ Login/Pass</button>` +
            `<button type="button" class="btn btn-gold btn-sm" data-pv-yt-idx="${idx}" style="flex:1; font-size:11px; padding:5px 6px; background:#dc2626; border-color:#dc2626;">🎬 Video YT</button>` +
            `</div>` +
            `</div>`
          );
        })
        .join('');
      clientiWrap.querySelectorAll('[data-pv-card-idx]').forEach((cardEl) => {
        cardEl.onclick = (e) => {
          if (e.target.closest('button, a, input, select')) return;
          apriAnteprimaEModificaClienteVenditore(Number(cardEl.dataset.pvCardIdx));
        };
      });
      clientiWrap.querySelectorAll('[data-pv-preview-idx]').forEach((btn) => {
        btn.onclick = () => apriAnteprimaEModificaClienteVenditore(Number(btn.dataset.pvPreviewIdx));
      });
      clientiWrap.querySelectorAll('[data-pv-edit-idx]').forEach((btn) => {
        btn.onclick = () => apriPannelloModificaCredenziali(Number(btn.dataset.pvEditIdx));
      });
      clientiWrap.querySelectorAll('[data-pv-yt-idx]').forEach((btn) => {
        btn.onclick = () => apriFinestraVideoYouTubeVenditore(Number(btn.dataset.pvYtIdx));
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
  const selInvImm = document.getElementById('invitoSelectImmobile');
  const selInvDir = document.getElementById('invitoSelectDriveFolder');
  try {
    const [rImm, rDir] = await Promise.all([
      fetch(`${VP_MONITOR_URL}?action=get_elenco_immobili&ts=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
      fetch(`${VP_MONITOR_URL}?action=get_drive_folders&ts=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null)
    ]);
    if (rImm && Array.isArray(rImm.immobili)) {
      cachedImmobiliSheet = rImm.immobili.filter((x) => x.tabName && x.tabName !== 'REPORT_48H_BOT');
      const fillImmSelect = (el) => {
        if (!el) return;
        const curVal = el.value;
        el.innerHTML = '<option value="">-- Seleziona Immobile Sheet --</option>';
        cachedImmobiliSheet.forEach((imm) => {
          const opt = document.createElement('option');
          opt.value = imm.tabName;
          const giaIscritto = cachedClienti.find((c) => String(c.idImmobile || '').trim().toLowerCase() === String(imm.tabName || '').trim().toLowerCase());
          const tag = giaIscritto ? ` • 🟢 @${giaIscritto.username}` : ' • 🆕 Da invitare';
          opt.textContent = `${imm.nome || imm.tabName} (${imm.totFoto || 0} foto)${el === selInvImm ? tag : ''}`;
          el.appendChild(opt);
        });
        if (curVal) el.value = curVal;
      };
      fillImmSelect(selImm);
      fillImmSelect(selInvImm);
    }
    if (rDir) {
      const folders = Array.isArray(rDir) ? rDir : (Array.isArray(rDir.folders) ? rDir.folders : []);
      const fillDirSelect = (el) => {
        if (!el) return;
        el.innerHTML = '<option value="">(Opzionale) Cartella Drive foto/video</option>';
        folders.forEach((f) => {
          const opt = document.createElement('option');
          opt.value = f.id;
          opt.textContent = f.cleanName || f.name;
          el.appendChild(opt);
        });
      };
      fillDirSelect(selDir);
      fillDirSelect(selInvDir);
    }
  } catch (e) {}
}

async function apriFinestraVideoYouTubeVenditore(idx) {
  const c = cachedClienti[idx];
  const card = document.getElementById('vpVideoWindowCard');
  const body = document.getElementById('vpVideoWindowBody');
  const sub = document.getElementById('vpVideoWindowSubTitle');
  if (!c || !card || !body) return;
  card.style.display = 'block';
  if (sub) sub.textContent = `@${c.username} • ${c.indirizzo || c.idImmobile}`;
  body.innerHTML = '<div style="padding:14px;font-size:12.5px;color:#475569;font-weight:700;">⏳ Caricamento video YouTube dal canale e dal foglio custom...</div>';
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const res = await window.vpPostApi({
      action: 'venditore_login',
      username: c.username || '',
      password: c.password || '',
      idImmobile: c.idImmobile || ''
    });
    if (res && res.ok) {
      window.vpSession = {
        username: c.username || '',
        password: c.password || '',
        sessionToken: res.sessionToken || '',
        data: res
      };
      if (typeof window.vpRenderYouTubeWindow === 'function') {
        window.vpRenderYouTubeWindow(res.youtubeVideos || [], res.immobile || {});
      }
    } else {
      body.innerHTML = `<div style="color:#dc2626;padding:10px;font-size:12.5px;">⚠️ ${esc((res && res.error) || 'Impossibile caricare i video dell\'immobile')}</div>`;
    }
  } catch (err) {
    body.innerHTML = `<div style="color:#dc2626;padding:10px;font-size:12.5px;">❌ Errore rete: ${esc(err.message)}</div>`;
  }
}

async function apriAnteprimaEModificaClienteVenditore(idx) {
  const c = cachedClienti[idx];
  const modal = document.getElementById('modalClientPreviewEdit');
  const titleEl = document.getElementById('cliPrevTitle');
  const bodyEl = document.getElementById('cliPrevBody');
  const closeBtn = document.getElementById('btnCliPrevClose');
  if (!c || !modal || !bodyEl) return;

  if (closeBtn) closeBtn.onclick = () => modal.classList.add('hidden');
  if (titleEl) titleEl.textContent = `👁️ Ciò che vede: ${c.nomeCliente || c.username}`;
  bodyEl.innerHTML = '<div style="padding:16px;font-size:13px;color:#475569;font-weight:700;">⏳ Caricamento vista reale del cliente da Vendi Con Giancani Immo...</div>';
  modal.classList.remove('hidden');

  let imm = {
    idImmobile: c.idImmobile || '',
    nomeCliente: c.nomeCliente || '',
    indirizzo: c.indirizzo || '',
    prezzo: c.prezzo || '',
    superficie: c.superficie || '',
    descrizioneF: '',
    foto: []
  };
  let cooldownTxt = 'Pronto';
  try {
    const res = await window.vpPostApi({
      action: 'venditore_login',
      username: c.username || '',
      password: c.password || '',
      idImmobile: c.idImmobile || ''
    });
    if (res && res.ok && res.immobile) {
      imm = { ...imm, ...res.immobile };
      if (res.cooldown && !res.cooldown.canPublish) cooldownTxt = '⏳ In pausa 4 ore dopo invio';
    }
  } catch (_) {}

  const fotoList = Array.isArray(imm.foto) ? imm.foto : (Array.isArray(imm.media) ? imm.media : []);
  const thumbsHtml = fotoList.slice(0, 6).map((f) => {
    const src = typeof f === 'string' ? f : (f.url || f.thumb || '');
    return src ? `<img src="${esc(src)}" alt="Foto immobile" style="width:78px;height:78px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;flex-shrink:0;">` : '';
  }).join('');

  bodyEl.innerHTML = `
    <div style="background:#0f172a;color:#f8fafc;border-radius:14px;padding:12px;border:2px solid #f59e0b;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <span style="background:#f59e0b;color:#0f172a;padding:2px 9px;border-radius:999px;font-size:10.5px;font-weight:900;">📱 ANTEPRIMA APP VENDITORE</span>
        <span style="font-size:11px;color:#93c5fd;font-weight:700;">${esc(cooldownTxt)}</span>
      </div>
      <div style="font-size:15px;font-weight:900;color:#fff;">🏠 ${esc(imm.indirizzo || imm.idImmobile)}</div>
      <div style="font-size:12.5px;color:#fde68a;margin-top:2px;">💰 ${esc(imm.prezzo || 'Su richiesta')} • 📐 ${esc(imm.superficie || '—')}</div>
      ${thumbsHtml ? `<div style="display:flex;gap:6px;overflow-x:auto;margin-top:8px;padding-bottom:4px;">${thumbsHtml}</div>` : '<div style="font-size:11px;color:#94a3b8;margin-top:6px;">Nessuna foto caricata nell\'anteprima.</div>'}
      <div style="margin-top:8px;background:rgba(255,255,255,0.08);border-radius:10px;padding:8px;font-size:12px;line-height:1.45;color:#e2e8f0;white-space:pre-wrap;">${esc(imm.descrizioneF || 'Descrizione Colonna F non ancora compilata.')}</div>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
        <a href="https://giancaniimmobiliare2-droid.github.io/area-venditori-pwa/" target="_blank" class="btn btn-cyan btn-sm" style="text-decoration:none;flex:1;">🌐 Apri App Venditori Live</a>
      </div>
    </div>

    <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:12px;">
      <strong style="font-size:13px;color:#0f172a;display:block;margin-bottom:8px;">✏️ Modifica Dati Visibili dal Cliente</strong>
      <div class="grid-2">
        <div><label>Nome Cliente</label><input id="cliEditNome" type="text" value="${esc(c.nomeCliente || '')}"></div>
        <div><label>Indirizzo / Zona</label><input id="cliEditInd" type="text" value="${esc(imm.indirizzo || c.indirizzo || '')}"></div>
        <div><label>Prezzo</label><input id="cliEditPrezzo" type="text" value="${esc(imm.prezzo || c.prezzo || '')}"></div>
        <div><label>Superficie (metri quadri)</label><input id="cliEditSup" type="text" value="${esc(imm.superficie || c.superficie || '')}"></div>
        <div><label>Username</label><input id="cliEditUser" type="text" value="${esc(c.username || '')}"></div>
        <div><label>Password</label><input id="cliEditPass" type="text" value="${esc(c.password || '')}"></div>
        <div><label>Email</label><input id="cliEditEmail" type="email" value="${esc(c.email || '')}"></div>
        <div>
          <label>Stato Account</label>
          <select id="cliEditAttivo">
            <option value="SI" ${String(c.attivo || 'SI').toUpperCase() !== 'NO' ? 'selected' : ''}>🟢 Attivo (SI)</option>
            <option value="NO" ${String(c.attivo || 'SI').toUpperCase() === 'NO' ? 'selected' : ''}>⛔ Sospeso (NO)</option>
          </select>
        </div>
      </div>
      <label style="margin-top:8px;">📝 Descrizione Colonna F (testo che vede e pubblica il cliente)</label>
      <textarea id="cliEditDescF" style="min-height:110px;">${esc(imm.descrizioneF || '')}</textarea>
      <div id="cliEditStatusMsg" style="font-size:12px;font-weight:700;margin-top:6px;"></div>
      <button id="btnCliSaveSellerChanges" type="button" class="btn btn-emerald" style="margin-top:8px;">💾 Salva Modifiche per il Cliente</button>
    </div>
  `;

  document.getElementById('btnCliSaveSellerChanges')?.addEventListener('click', async () => {
    const btn = document.getElementById('btnCliSaveSellerChanges');
    const st = document.getElementById('cliEditStatusMsg');
    if (btn) btn.disabled = true;
    if (st) { st.style.color = '#334155'; st.textContent = '⏳ Salvataggio su Google Sheet...'; }
    try {
      const payload = {
        action: 'venditore_aggiorna_scheda_cliente',
        oldUsername: c.username || '',
        idImmobile: c.idImmobile || '',
        newUsername: document.getElementById('cliEditUser')?.value.trim() || c.username,
        newPassword: document.getElementById('cliEditPass')?.value.trim() || '',
        nomeCliente: document.getElementById('cliEditNome')?.value.trim() || '',
        indirizzo: document.getElementById('cliEditInd')?.value.trim() || '',
        prezzo: document.getElementById('cliEditPrezzo')?.value.trim() || '',
        superficie: document.getElementById('cliEditSup')?.value.trim() || '',
        descrizioneF: document.getElementById('cliEditDescF')?.value.trim() || '',
        emailCliente: document.getElementById('cliEditEmail')?.value.trim() || '',
        attivo: document.getElementById('cliEditAttivo')?.value || 'SI'
      };
      const resp = await fetch(VP_LIVE_EDIT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const out = await resp.json();
      if (out && out.ok) {
        if (st) { st.style.color = '#059669'; st.textContent = '✅ Modifiche salvate! Il cliente vedrà subito i dati aggiornati.'; }
        await caricaPubblicazioniVenditori();
      } else {
        if (st) { st.style.color = '#dc2626'; st.textContent = '❌ ' + ((out && out.error) || 'Errore salvataggio'); }
      }
    } catch (err) {
      if (st) { st.style.color = '#dc2626'; st.textContent = '❌ Errore rete: ' + err.message; }
    } finally {
      if (btn) btn.disabled = false;
    }
  });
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
    caricaOpzioniImmobiliPerIncrocio();
  } catch (err) {
    if (statusEl) statusEl.textContent = 'Errore rete: ' + err.message;
  }
}

function gestisciCambioImmobileInvito() {
  const idImm = (document.getElementById('invitoSelectImmobile')?.value || '').trim();
  const matchBox = document.getElementById('invitoMatchStatus');
  if (!idImm) {
    if (matchBox) matchBox.style.display = 'none';
    return;
  }
  const existing = cachedClienti.find(
    (c) => String(c.idImmobile || '').trim().toLowerCase() === idImm.toLowerCase()
  );
  const immObj = cachedImmobiliSheet.find((x) => String(x.tabName || '') === idImm);
  const immLabel = (immObj && (immObj.nome || immObj.tabName)) || idImm.replace(/_/g, ' ');

  if (existing) {
    if (document.getElementById('invitoNome')) document.getElementById('invitoNome').value = existing.nomeCliente || '';
    if (document.getElementById('invitoEmail')) document.getElementById('invitoEmail').value = existing.email || '';
    if (document.getElementById('invitoUser')) document.getElementById('invitoUser').value = existing.username || '';
    if (document.getElementById('invitoPass')) document.getElementById('invitoPass').value = existing.password || '';
    if (matchBox) {
      matchBox.style.display = 'block';
      matchBox.style.background = '#dcfce7';
      matchBox.style.borderColor = '#86efac';
      matchBox.style.color = '#166534';
      matchBox.textContent = `🟢 Incrocio trovato! Account @${existing.username} già collegato a questo immobile (puoi comunque aggiornare o inviare l'invito).`;
    }
  } else {
    const sug = suggerisciCredenzialiDaImmobile(immLabel, (document.getElementById('invitoNome')?.value || '').trim());
    if (document.getElementById('invitoUser')) document.getElementById('invitoUser').value = sug.username;
    if (document.getElementById('invitoPass')) document.getElementById('invitoPass').value = sug.password;
    if (matchBox) {
      matchBox.style.display = 'block';
      matchBox.style.background = '#e0f2fe';
      matchBox.style.borderColor = '#7dd3fc';
      matchBox.style.color = '#075985';
      matchBox.textContent = `🆕 Immobile "${immLabel}" pronto da associare: ho preparato username e password per l'invito al venditore.`;
    }
  }
}

async function generaEIncrociaInvitoVenditore({ alsoSendEmail = false } = {}) {
  const idImmobile = (document.getElementById('invitoSelectImmobile')?.value || '').trim();
  const cartellaDriveId = (document.getElementById('invitoSelectDriveFolder')?.value || '').trim();
  const nomeCliente = (document.getElementById('invitoNome')?.value || '').trim();
  const emailCliente = (document.getElementById('invitoEmail')?.value || '').trim();
  const username = (document.getElementById('invitoUser')?.value || '').trim();
  const password = (document.getElementById('invitoPass')?.value || '').trim();
  const linkSito = (document.getElementById('invitoSiteLink')?.value || 'https://www.immobiliaregiancani.it/app-venditori/').trim();
  const msgEl = document.getElementById('invitoMsg');
  const resBox = document.getElementById('invitoResultBox');
  const txtArea = document.getElementById('invitoPreviewText');

  if (!idImmobile) {
    if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = '⚠️ Seleziona prima un Immobile caricato dallo Sheet!'; }
    return;
  }
  if (!username || !password) {
    if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = '⚠️ Compila Username e Password (o premi 🎲 Suggerisci).'; }
    return;
  }
  if (alsoSendEmail && (!emailCliente || !emailCliente.includes('@'))) {
    if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = '⚠️ Inserisci l\'email del venditore per inviare via email!'; }
    return;
  }

  if (msgEl) {
    msgEl.style.color = '#334155';
    msgEl.textContent = alsoSendEmail ? '📧 Incrocio sullo Sheet ed invio email in corso...' : '⏳ Incrocio immobile sullo Sheet e creazione invito...';
  }

  const customEmailBody = (alsoSendEmail && txtArea && txtArea.value.trim()) ? txtArea.value.trim() : '';

  try {
    const res = await fetch(VP_MONITOR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'venditore_incrocia_immobile',
        username,
        password,
        nomeCliente: nomeCliente || username,
        emailCliente,
        inviaEmail: Boolean(alsoSendEmail),
        linkApp: linkSito,
        customEmailBody,
        idImmobile,
        cartellaDriveId
      })
    });
    const data = await res.json();
    if (!data || !data.ok) {
      if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = '❌ ' + ((data && data.error) || 'Errore incrocio Sheet'); }
      return;
    }

    const testoInvito = costruisciTestoInvitoVenditore({
      nomeVenditore: nomeCliente,
      immobileLabel: data.indirizzo || idImmobile.replace(/_/g, ' '),
      prezzo: data.prezzo,
      superficie: data.superficie,
      username: data.username || username,
      password,
      linkSito
    });
    if (txtArea && (!alsoSendEmail || !txtArea.value.trim())) {
      txtArea.value = testoInvito;
    }
    if (resBox) resBox.style.display = 'block';

    if (msgEl) {
      if (alsoSendEmail) {
        msgEl.style.color = data.emailInviata ? '#059669' : '#b45309';
        msgEl.textContent = data.emailInviata
          ? `✅ Account attivo e invito inviato via Email a ${emailCliente}!`
          : `⚠️ Account attivo sullo Sheet, ma invio email fallito: ${data.emailError || 'errore'}`;
      } else {
        msgEl.style.color = '#059669';
        msgEl.textContent = `✅ Account collegato (${data.mediaCount || 0} foto/video) e invito pronto da inviare!`;
      }
    }
    await caricaPubblicazioniVenditori();
  } catch (err) {
    if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = '❌ Errore rete: ' + err.message; }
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

  document.querySelectorAll('#pvSubNav [data-pv-sub]').forEach((btn) => {
    btn.addEventListener('click', () => selezionaPvSubTab(btn.dataset.pvSub));
  });
  const invRefreshBtn = document.getElementById('btnInvitoRefreshSheet');
  const invSelImm = document.getElementById('invitoSelectImmobile');
  const invSuggestBtn = document.getElementById('btnInvitoSuggest');
  const invGenBtn = document.getElementById('btnInvitoGenera');
  const invWaBtn = document.getElementById('btnInvitoWhatsApp');
  const invMailBtn = document.getElementById('btnInvitoEmail');
  const invCopyBtn = document.getElementById('btnInvitoCopia');

  if (invRefreshBtn) invRefreshBtn.addEventListener('click', () => caricaOpzioniImmobiliPerIncrocio());
  if (invSelImm) invSelImm.addEventListener('change', () => gestisciCambioImmobileInvito());
  if (invSuggestBtn) {
    invSuggestBtn.addEventListener('click', () => {
      const idImm = document.getElementById('invitoSelectImmobile')?.value || '';
      const nome = document.getElementById('invitoNome')?.value || '';
      const sug = suggerisciCredenzialiDaImmobile(idImm, nome);
      if (document.getElementById('invitoUser')) document.getElementById('invitoUser').value = sug.username;
      if (document.getElementById('invitoPass')) document.getElementById('invitoPass').value = sug.password;
    });
  }
  if (invGenBtn) invGenBtn.addEventListener('click', () => generaEIncrociaInvitoVenditore({ alsoSendEmail: false }));
  if (invMailBtn) invMailBtn.addEventListener('click', () => generaEIncrociaInvitoVenditore({ alsoSendEmail: true }));
  if (invWaBtn) {
    invWaBtn.addEventListener('click', () => {
      const tel = document.getElementById('invitoTel')?.value || '';
      const txt = document.getElementById('invitoPreviewText')?.value || '';
      if (!txt.trim()) return;
      inviaInvitoWhatsApp(tel, txt);
    });
  }
  if (invCopyBtn) {
    invCopyBtn.addEventListener('click', () => {
      const txt = document.getElementById('invitoPreviewText')?.value || '';
      const msgEl = document.getElementById('invitoMsg');
      if (txt.trim()) copiaInvitoNegliAppunti(txt, msgEl);
    });
  }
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
