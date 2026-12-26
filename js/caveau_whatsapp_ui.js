// Caveau Clienti stile WhatsApp — Immobiliare Giancani
import { detectCaveauNode, getCaveauFileUrl, apiGetClienti, apiGetCliente, apiUploadChat, CATS, CAT_LABEL, esc, metriQuadri } from './caveau_client.js';

const S = { clienti: [], attivo: null, q: '', cartella: false, invio: false, online: false, pendingFiles: [], progressTxt: '' };
const $ = (s, r = document) => r.querySelector(s);

const CSS = `
#caveauWhatsappRoot .cw{display:flex;flex-direction:column;height:calc(100vh - 150px);min-height:520px;background:#efeae2;border-radius:14px;overflow:hidden;border:1px solid #d1d7db}
#caveauWhatsappRoot .cw-top{background:#075e54;color:#fff;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
#caveauWhatsappRoot .cw-st{font-size:12px;font-weight:700}
#caveauWhatsappRoot .cw-top button{background:#25d366;color:#053b33;border:0;border-radius:18px;padding:7px 12px;font-weight:800}
#caveauWhatsappRoot .cw-body{display:flex;flex:1;min-height:0}
#caveauWhatsappRoot .cw-side{width:38%;max-width:300px;background:#fff;border-right:1px solid #e9edef;display:flex;flex-direction:column}
#caveauWhatsappRoot .cw-side input{margin:8px;padding:9px 12px;border-radius:18px;border:1px solid #e9edef;background:#f0f2f5}
#caveauWhatsappRoot .cw-list{overflow-y:auto;flex:1}
#caveauWhatsappRoot .cw-card{padding:11px 12px;border-bottom:1px solid #f0f2f5;cursor:pointer}
#caveauWhatsappRoot .cw-card.act{background:#f0f2f5}
#caveauWhatsappRoot .cw-cn{font-weight:800;color:#111b21;font-size:13.5px}
#caveauWhatsappRoot .cw-sub{font-size:11.5px;color:#667781;margin-top:2px}
#caveauWhatsappRoot .cw-badge{display:inline-block;background:#25d366;color:#fff;border-radius:10px;padding:1px 7px;font-size:10.5px;margin-left:4px}
#caveauWhatsappRoot .cw-main{flex:1;display:flex;flex-direction:column;min-width:0}
#caveauWhatsappRoot .cw-hd{background:#f0f2f5;padding:9px 12px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;border-bottom:1px solid #e9edef}
#caveauWhatsappRoot .cw-hd button{border:1px solid #075e54;background:#fff;color:#075e54;border-radius:16px;padding:6px 10px;font-size:12px;font-weight:700}
#caveauWhatsappRoot .cw-fold{background:#fff;padding:8px 12px;max-height:40%;overflow-y:auto;border-bottom:1px solid #e9edef}
#caveauWhatsappRoot .cw-fg{margin-bottom:6px}
#caveauWhatsappRoot .cw-fgt{font-weight:800;font-size:12px;color:#075e54}
#caveauWhatsappRoot .cw-fl{display:block;font-size:12px;padding:3px 0 3px 10px;color:#027eb5;text-decoration:none}
#caveauWhatsappRoot .cw-msgs{flex:1;overflow-y:auto;padding:12px}
#caveauWhatsappRoot .cw-m{display:flex;margin-bottom:8px}
#caveauWhatsappRoot .cw-m.me{justify-content:flex-end}
#caveauWhatsappRoot .cw-bub{max-width:85%;padding:8px 10px;border-radius:9px;font-size:13px;box-shadow:0 1px .5px rgba(0,0,0,.13);white-space:pre-wrap;word-break:break-word}
#caveauWhatsappRoot .me .cw-bub{background:#dcf8c6}
#caveauWhatsappRoot .ai .cw-bub{background:#fff}
#caveauWhatsappRoot .cw-att{display:block;font-weight:700;color:#027eb5;text-decoration:none;margin-bottom:3px}
#caveauWhatsappRoot .cw-cat{font-size:11px;color:#075e54;font-weight:700}
#caveauWhatsappRoot .cw-time{font-size:10px;color:#667781;text-align:right;margin-top:3px}
#caveauWhatsappRoot .cw-sig{font-weight:800;color:#075e54}
#caveauWhatsappRoot .cw-send{background:#f0f2f5;padding:8px;border-top:1px solid #e9edef}
#caveauWhatsappRoot .cw-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:6px;font-size:12px}
#caveauWhatsappRoot .cw-tools button,#caveauWhatsappRoot .cw-tools select{border:1px solid #d1d7db;background:#fff;border-radius:16px;padding:6px 10px;font-size:12px}
#caveauWhatsappRoot .cw-in{display:flex;gap:6px}
#caveauWhatsappRoot .cw-in textarea{flex:1;border-radius:20px;border:0;padding:10px 14px;resize:none;font-size:14px}
#caveauWhatsappRoot .cw-in button{background:#075e54;color:#fff;border:0;border-radius:50%;width:46px;height:46px;font-size:18px}
#caveauWhatsappRoot .cw-empty{color:#667781;text-align:center;padding:24px;font-size:13px}
#caveauWhatsappRoot .cw-pending{font-size:12px;color:#075e54;font-weight:700;padding:4px 2px}
@media (max-width:640px){#caveauWhatsappRoot .cw-body.chat-open .cw-side{display:none}#caveauWhatsappRoot .cw-body:not(.chat-open) .cw-main{display:none}#caveauWhatsappRoot .cw-side{width:100%;max-width:none}}
`;

function injectCss() {
  if (document.getElementById('cwStyle')) return;
  const st = document.createElement('style');
  st.id = 'cwStyle';
  st.textContent = CSS;
  document.head.appendChild(st);
}

export async function initCaveauWhatsappUI() {
  const root = $('#caveauWhatsappRoot');
  if (!root) return;
  injectCss();
  root.innerHTML = `<div class="cw">
    <div class="cw-top"><span class="cw-st" id="cwStato">⏳ Collegamento al Caveau Xiaomi...</span>
      <div style="display:flex;gap:6px;"><button type="button" id="cwRefresh">🔄</button><button type="button" id="cwNew">+ Nuovo Cliente</button></div></div>
    <div class="cw-body" id="cwBody">
      <div class="cw-side"><input id="cwSearch" placeholder="🔍 Cerca cliente o pratica..."><div class="cw-list" id="cwList"></div></div>
      <div class="cw-main"><div id="cwHead"></div><div id="cwFold"></div><div class="cw-msgs" id="cwMsgs"><div class="cw-empty">Seleziona un cliente o crea una nuova pratica.</div></div><div class="cw-send" id="cwSend"></div></div>
    </div></div>`;
  $('#cwNew').onclick = nuovoCliente;
  $('#cwRefresh').onclick = () => connetti();
  $('#cwSearch').oninput = (e) => { S.q = e.target.value.toLowerCase(); renderLista(); };
  await connetti();
}

async function connetti() {
  const st = $('#cwStato');
  const r = await detectCaveauNode();
  S.online = r.ok;
  if (st) st.textContent = r.ok ? '🟢 Caveau Xiaomi connesso via Tailscale' : '🔴 Caveau non raggiungibile: attiva Tailscale sul telefono';
  if (r.ok) await caricaClienti();
}

async function caricaClienti() {
  try { S.clienti = await apiGetClienti(); } catch { S.clienti = []; }
  renderLista();
}

function renderLista() {
  const list = $('#cwList');
  if (!list) return;
  const f = S.clienti.filter((c) => !S.q || c.nome.toLowerCase().includes(S.q));
  list.innerHTML = f.map((c) => `<div class="cw-card ${S.attivo?.nome === c.nome ? 'act' : ''}" data-n="${esc(c.nome)}">
      <div class="cw-cn">${esc(c.nome.replace(/_/g, ' '))}${c.ha_contratto ? '<span class="cw-badge">📄 Contratto</span>' : ''}</div>
      <div class="cw-sub">📂 ${c.tot_files || 0} documenti${c.ultimo_aggiornamento ? ' · ' + esc(c.ultimo_aggiornamento.slice(0, 10)) : ''}</div></div>`).join('')
    || `<div class="cw-empty">${S.online ? 'Nessun cliente. Tocca "+ Nuovo Cliente".' : 'Nessuna connessione al Caveau.'}</div>`;
  list.querySelectorAll('.cw-card').forEach((el) => { el.onclick = () => apriCaveauCliente(el.dataset.n); });
}

async function nuovoCliente() {
  const n = prompt('Nome cliente / pratica (es. Rossi Mario Via Roma):');
  if (!n || !n.trim()) return;
  await apriCaveauCliente(n.trim());
  await caricaClienti();
}

export async function apriCaveauCliente(nome) {
  try {
    S.attivo = await apiGetCliente(nome);
  } catch (e) {
    alert('Caveau non raggiungibile: ' + e.message);
    return;
  }
  S.cartella = false;
  $('#cwBody')?.classList.add('chat-open');
  renderLista();
  renderChat();
}

function fileUrl(cat, file) { return getCaveauFileUrl(S.attivo.nome, cat, file); }

function renderChat() {
  const c = S.attivo;
  if (!c) return;
  const totFile = CATS.reduce((n, k) => n + (c.categorie?.[k]?.length || 0), 0);
  $('#cwHead').innerHTML = `<div class="cw-hd">
      <div><button type="button" id="cwBack" style="border:0;background:transparent;font-size:16px;padding:0 6px 0 0;">←</button><strong>${esc(c.nome.replace(/_/g, ' '))}</strong></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" id="cwFoldBtn">📂 Cartella (${totFile})</button><button type="button" id="cwTecBtn">📐 Ufficio Tecnico</button></div></div>`;
  $('#cwFold').innerHTML = S.cartella ? `<div class="cw-fold">${CATS.map((k) => `<div class="cw-fg"><div class="cw-fgt">${CAT_LABEL[k]}</div>${(c.categorie?.[k] || []).map((f) => `<a class="cw-fl" href="${fileUrl(k, f.file)}" target="_blank" rel="noopener">👁️ ${esc(f.file)}</a>`).join('') || '<span class="cw-fl" style="color:#94a3b8;">— vuota</span>'}</div>`).join('')}</div>` : '';
  const msgs = (c.chat || []).map((m) => {
    const ora = esc((m.ts || '').replace('T', ' ').slice(0, 16));
    const mio = `<div class="cw-m me"><div class="cw-bub">${m.file ? `<a class="cw-att" href="${fileUrl(m.cat, m.file)}" target="_blank" rel="noopener">📎 ${esc(m.file)}</a>` : ''}${m.cat ? `<div class="cw-cat">🗂 ${esc(CAT_LABEL[m.cat] || m.cat)}</div>` : ''}${m.nota ? esc(m.nota) : ''}<div class="cw-time">${ora} ✓✓</div></div></div>`;
    const dati = m.dati_estratti && Object.keys(m.dati_estratti).length
      ? '\n\n📐 Dati tecnici estratti:\n' + Object.entries(m.dati_estratti).map(([k, v]) => `• ${k.replace(/_/g, ' ')}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n') : '';
    const risposta = esc(metriQuadri((m.risposta || '') + dati)).replace(/— Immobiliare Giancani/g, '<span class="cw-sig">— Immobiliare Giancani</span>');
    return mio + (m.risposta ? `<div class="cw-m ai"><div class="cw-bub">🤖 ${risposta}</div></div>` : '');
  }).join('');
  $('#cwMsgs').innerHTML = (msgs || '<div class="cw-empty">Pratica pronta. Invia il primo documento o messaggio.</div>') + (S.invio ? `<div class="cw-pending">⏳ ${esc(S.progressTxt || 'Invio e archiviazione in corso sullo Xiaomi...')}</div>` : '');
  $('#cwMsgs').scrollTop = $('#cwMsgs').scrollHeight;
  const pfLabel = S.pendingFiles.length
    ? `✔ ${S.pendingFiles.length} file selezionati: ${S.pendingFiles.map((f) => f.name).join(', ').slice(0, 80)}${S.pendingFiles.length > 0 ? ' <button type="button" id="cwClrFiles" style="border:0;background:#fee2e2;color:#b91c1c;border-radius:10px;padding:1px 6px;font-weight:800;">✕</button>' : ''}`
    : '';
  $('#cwSend').innerHTML = `<div class="cw-tools">
      <input type="file" id="cwFoto" accept="image/*" multiple capture="environment" hidden><button type="button" id="cwBtFoto">📷 Foto (Multi)</button>
      <input type="file" id="cwFile" accept=".pdf,image/*,.csv,.txt" multiple hidden><button type="button" id="cwBtFile">📎 PDF/File (Multi)</button>
      <select id="cwCat"><option value="">🧠 Smista automatico</option>${CATS.map((k) => `<option value="${k}">${CAT_LABEL[k]}</option>`).join('')}</select>
      <label><input type="checkbox" id="cwAi" style="width:auto;"> 🤖 Analisi AI (più lenta)</label>
      <span id="cwFileName" style="color:#075e54;font-weight:700;">${pfLabel}</span></div>
    <div class="cw-in"><textarea id="cwTxt" rows="1" placeholder="Scrivi un messaggio o una nota..."></textarea><button type="button" id="cwInvia" ${S.invio ? 'disabled' : ''}>➤</button></div>`;
  $('#cwBack').onclick = () => $('#cwBody')?.classList.remove('chat-open');
  $('#cwFoldBtn').onclick = () => { S.cartella = !S.cartella; renderChat(); };
  $('#cwTecBtn').onclick = () => window.apriTecnicoPerCliente?.(c.nome);
  $('#cwBtFoto').onclick = () => $('#cwFoto').click();
  $('#cwBtFile').onclick = () => $('#cwFile').click();
  const aggiungiFiles = (e) => {
    const added = Array.from(e.target.files || []);
    added.forEach((f) => {
      if (!S.pendingFiles.some((x) => x.name === f.name && x.size === f.size)) S.pendingFiles.push(f);
    });
    e.target.value = '';
    renderChat();
  };
  $('#cwFoto').onchange = aggiungiFiles;
  $('#cwFile').onchange = aggiungiFiles;
  if ($('#cwClrFiles')) $('#cwClrFiles').onclick = () => { S.pendingFiles = []; renderChat(); };
  $('#cwInvia').onclick = invia;
}

async function invia() {
  if (S.invio || !S.attivo) return;
  const nota = $('#cwTxt').value.trim();
  const files = S.pendingFiles.slice();
  if (!nota && !files.length) return;
  const categoria = $('#cwCat').value;
  const usaAi = $('#cwAi').checked;
  S.invio = true;
  try {
    if (!files.length) {
      S.progressTxt = 'Invio nota in corso sullo Xiaomi...';
      renderChat();
      S.attivo = await apiUploadChat({ cliente: S.attivo.nome, nota, categoria, usaAi, file: null });
    } else {
      for (let i = 0; i < files.length; i++) {
        S.progressTxt = `Invio file ${i + 1}/${files.length}: ${files[i].name}...`;
        renderChat();
        S.attivo = await apiUploadChat({
          cliente: S.attivo.nome,
          nota: i === 0 ? nota : '',
          categoria,
          usaAi,
          file: files[i]
        });
      }
      S.pendingFiles = [];
    }
    caricaClienti();
  } catch (e) {
    alert('Invio non riuscito: ' + e.message + '\nControlla che Tailscale sia attivo.');
  }
  S.invio = false;
  S.progressTxt = '';
  renderChat();
}
