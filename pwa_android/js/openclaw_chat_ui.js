/**
 * Immobiliare Giancani Master — Chat OpenClaw stile WhatsApp
 * Sistema ibrido a risparmio token:
 *   1) Parsing Visure PDF/TXT/CSV 100% LOCALE (0 token!) + salvataggio in Mappe -> Controllati
 *   2) Invio messaggi/domande diretto al tuo nodo OpenClaw (/v1/chat/completions)
 *   3) Foto & documenti con anteprima in chat + fallback Telegram (@Antigravity1981bot)
 *
 * — Immobiliare Giancani
 */
(function () {
  const CHAT_KEY = 'GIANCANI_OPENCLAW_CHAT_V1';
  const CFG_KEY = 'GIANCANI_OPENCLAW_CFG_V1';
  const TG_BOT_URL = 'https://t.me/Antigravity1981bot';
  const DRIVE_FOLDER_URL = 'https://drive.google.com/drive/folders/10JOsXlUnMn9KX0YtNjd5k2fbUo1qJchw';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nowHHMM = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const loadJson = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || '') || fb; } catch { return fb; } };
  const saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  function compressPhoto(file, maxW = 640, q = 0.62) {
    return new Promise((resolve) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const sc = Math.min(1, maxW / img.width);
          const cv = document.createElement('canvas');
          cv.width = Math.round(img.width * sc);
          cv.height = Math.round(img.height * sc);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          resolve(cv.toDataURL('image/jpeg', q));
        };
        img.onerror = () => resolve('');
        img.src = fr.result;
      };
      fr.onerror = () => resolve('');
      fr.readAsDataURL(file);
    });
  }

  function initOpenClawChatUI(containerId = 'openclawChatRoot') {
    const root = document.getElementById(containerId);
    if (!root || root.dataset.ocInit === '1') return;
    root.dataset.ocInit = '1';

    let cfg = loadJson(CFG_KEY, {
      url: 'http://100.121.235.36:11435',
      model: 'qwen2.5-coder:3b',
    });
    let messages = loadJson(CHAT_KEY, [
      {
        from: 'bot',
        time: nowHHMM(),
        text: 'Ciao! Sono <strong>OpenClaw</strong> 🤖<br>Scrivimi come su WhatsApp oppure invia <strong>📎 Visure PDF, CSV, documenti</strong> o <strong>📸 Foto</strong>.<br>• Le <strong>Visure PDF</strong> vengono estratte subito <strong>in locale (0 token!)</strong> e salvate in <strong>Mappe → 📂 Controllati</strong>.<br>• Se sono offline fuori rete Tailscale, puoi inoltrare tutto in 1 clic su <strong>Telegram (@Antigravity1981bot)</strong>.<br><br><em>— Immobiliare Giancani</em>',
        raw: true,
      },
    ]);

    root.innerHTML = `
      <div class="oc-wrap">
        <div class="oc-header">
          <div class="oc-avatar">🤖</div>
          <div class="oc-head-info">
            <strong>OpenClaw • Assistente Locale</strong>
            <div class="oc-head-status"><span id="ocDot" class="oc-dot"></span><span id="ocStatusTxt">Verifica connessione...</span></div>
          </div>
          <button type="button" class="oc-hbtn" id="ocBtnClear" title="Pulisci chat">🗑️</button>
          <button type="button" class="oc-hbtn" id="ocBtnCfg" title="Impostazioni indirizzo OpenClaw">⚙️</button>
        </div>

        <div id="ocSettings" class="oc-settings">
          <strong>⚙️ Indirizzo Nodo OpenClaw (Router porta 11435)</strong>
          <input id="ocCfgUrl" type="url" value="${esc(cfg.url)}" placeholder="http://100.121.235.36:11435">
          <div class="oc-presets">
            <button type="button" class="oc-preset" data-preset="http://100.121.235.36:11435">🍓 Raspberry Tailscale</button>
            <button type="button" class="oc-preset" data-preset="http://localhost:11435">💻 PC Locale :11435</button>
            <button type="button" class="oc-preset" data-preset="http://localhost:11434">🦙 Ollama :11434</button>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" id="ocSaveCfg" class="oc-b-btn gold" style="flex:1;">💾 Salva &amp; Testa</button>
            <a href="${DRIVE_FOLDER_URL}" target="_blank" rel="noopener" class="oc-b-btn">📁 Drive Catasto</a>
          </div>
        </div>

        <div id="ocMessages" class="oc-messages"></div>

        <div class="oc-quick-bar">
          <button type="button" class="oc-qchip" id="ocQVisura">📄 Invia Visura PDF</button>
          <button type="button" class="oc-qchip" id="ocQPhoto">📸 Scatta Foto</button>
          <button type="button" class="oc-qchip" id="ocQStatus">📡 Stato OpenClaw</button>
          <button type="button" class="oc-qchip" id="ocQMaps">🗺️ Apri Mappe</button>
          <a class="oc-qchip" href="${TG_BOT_URL}" target="_blank" rel="noopener" style="text-decoration:none;">✈️ Telegram Bot</a>
        </div>

        <div class="oc-input-bar">
          <label class="oc-icon-btn" title="Allega Visura PDF, CSV, TXT o documento">
            📎
            <input id="ocInpDoc" type="file" accept=".pdf,.csv,.txt,.doc,.docx,.xls,.xlsx,.json" style="display:none;">
          </label>
          <label class="oc-icon-btn" title="Scatta o scegli una foto">
            📸
            <input id="ocInpPhoto" type="file" accept="image/*" capture="environment" style="display:none;">
          </label>
          <input id="ocTextInp" class="oc-text-inp" type="text" placeholder="Scrivi un messaggio a OpenClaw...">
          <button type="button" id="ocSendBtn" class="oc-send-btn" title="Invia">➤</button>
        </div>
      </div>
    `;

    const $ = (s) => root.querySelector(s);
    const msgBox = $('#ocMessages');

    function persist() {
      // Limita la cronologia agli ultimi 60 messaggi per non riempire la memoria del telefono
      if (messages.length > 60) messages = messages.slice(-60);
      saveJson(CHAT_KEY, messages);
    }

    function renderMessages() {
      msgBox.innerHTML = messages.map((m) => {
        const media = m.photo ? `<img class="oc-photo" src="${m.photo}" alt="Foto">` : '';
        const fileBox = m.fileName ? `<div class="oc-file-box">📄 <span>${esc(m.fileName)}${m.fileSize ? ` (${m.fileSize})` : ''}</span></div>` : '';
        const body = m.raw ? m.text : esc(m.text).replace(/\n/g, '<br>');
        const acts = [];
        if (m.shareText) {
          acts.push(`<a class="oc-b-btn tg" href="https://t.me/share/url?url=${encodeURIComponent('https://www.immobiliaregiancani.it')}&text=${encodeURIComponent(m.shareText)}" target="_blank" rel="noopener">✈️ Inoltra TG</a>`);
          acts.push(`<a class="oc-b-btn" href="https://wa.me/?text=${encodeURIComponent(m.shareText)}" target="_blank" rel="noopener">💬 WA</a>`);
        }
        if (m.openMaps) {
          acts.push(`<button type="button" class="oc-b-btn gold" onclick="window.uiGoStep && window.uiGoStep(10)">🗺️ Vedi in Mappe</button>`);
        }
        return `
          <div class="oc-msg ${m.from === 'me' ? 'me' : 'bot'}">
            ${media}${fileBox}
            <div>${body}</div>
            ${acts.length ? `<div class="oc-bubble-actions">${acts.join('')}</div>` : ''}
            <div class="oc-meta"><span>${esc(m.time || '')}</span>${m.from === 'me' ? '<span>✓✓</span>' : ''}</div>
          </div>
        `;
      }).join('');
      msgBox.scrollTop = msgBox.scrollHeight;
    }

    function pushMsg(obj) {
      messages.push({ time: nowHHMM(), ...obj });
      persist();
      renderMessages();
    }

    async function checkOnline() {
      const dot = $('#ocDot');
      const st = $('#ocStatusTxt');
      const base = String(cfg.url || '').replace(/\/+$/, '');
      if (!base) { dot.classList.remove('online'); st.textContent = 'Configura URL OpenClaw'; return false; }
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 3500);
        const testPath = base.includes(':11434') ? `${base}/api/tags` : `${base}/v1/models`;
        const r = await fetch(testPath, { signal: ctrl.signal });
        clearTimeout(t);
        if (r.ok) {
          dot.classList.add('online');
          st.textContent = `Online • Sistema ibrido (${base.replace(/^https?:\/\//, '')})`;
          return true;
        }
      } catch {}
      dot.classList.remove('online');
      st.textContent = 'Offline / Rete esterna — salva locale & inoltra TG';
      return false;
    }

    async function callOpenClawText(promptText) {
      const base = String(cfg.url || '').replace(/\/+$/, '');
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 35000);
      try {
        if (base.includes(':11434')) {
          const r = await fetch(`${base}/api/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: cfg.model || 'qwen2.5-coder:3b', prompt: promptText, stream: false }),
            signal: ctrl.signal,
          });
          clearTimeout(t);
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const d = await r.json();
          return d.response || '';
        }
        const r = await fetch(`${base}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: cfg.model || 'openclaw',
            messages: [
              { role: 'system', content: 'Sei OpenClaw, assistente locale di Immobiliare Giancani. Rispondi in italiano chiaro, usa sempre "metri quadri" per esteso e chiudi con "— Immobiliare Giancani".' },
              { role: 'user', content: promptText },
            ],
            temperature: 0.2,
          }),
          signal: ctrl.signal,
        });
        clearTimeout(t);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const d = await r.json();
        return d.choices?.[0]?.message?.content || '';
      } catch (err) {
        clearTimeout(t);
        throw err;
      }
    }

    async function handleSendText() {
      const inp = $('#ocTextInp');
      const txt = (inp.value || '').trim();
      if (!txt) return;
      inp.value = '';
      pushMsg({ from: 'me', text: txt, shareText: txt });

      // Prima prova se il messaggio contiene un testo Visura / Codice Fiscale (parsing 0 token!)
      const VP = window.FavaraVisuraParser;
      if (VP && /\b[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]\b/i.test(txt)) {
        const parsed = VP.parseVisuraText(txt);
        if (parsed.owners.length) {
          if (parsed.foglio && parsed.particella) VP.saveImportedVisura(parsed.foglio, parsed.particella, parsed.owners);
          const summary = parsed.owners.map((o) => `• <strong>${esc(o.cognome)} ${esc(o.nome)}</strong> (${esc(o.cf)}) — ${esc(o.dob || 'n/d')} · ${esc(o.flag || '')} ${esc(o.luogo || '')}`).join('<br>');
          pushMsg({
            from: 'bot',
            raw: true,
            openMaps: true,
            text: `✅ <strong>Estratto in locale (0 token!)</strong><br>${parsed.foglio ? `📜 Fg. ${Number(parsed.foglio)} · Part. ${esc(parsed.particella)}<br>` : ''}${summary}<br><br><em>Salvato in Mappe → 📂 Controllati — Immobiliare Giancani</em>`,
            shareText: `Visura estratta:\n${txt}\n— Immobiliare Giancani`,
          });
          return;
        }
      }

      try {
        const reply = await callOpenClawText(txt);
        pushMsg({ from: 'bot', text: reply || 'Ricevuto — Immobiliare Giancani' });
      } catch {
        pushMsg({
          from: 'bot',
          raw: true,
          text: `🟡 <strong>OpenClaw non raggiungibile ora</strong> dalla rete del telefono.<br>Il tuo messaggio è salvato qui in locale. Puoi inoltrarlo subito su <strong>Telegram</strong> o aprire il pannello ⚙️ per controllare l'IP Tailscale.<br><em>— Immobiliare Giancani</em>`,
          shareText: txt,
        });
      }
    }

    async function handleDocUpload(file) {
      if (!file) return;
      const sizeKb = `${Math.max(1, Math.round(file.size / 1024))} KB`;
      pushMsg({ from: 'me', fileName: file.name, fileSize: sizeKb, text: `Documento allegato per archiviazione e analisi`, shareText: `File per OpenClaw: ${file.name} (${sizeKb}) — Immobiliare Giancani` });

      const VP = window.FavaraVisuraParser;
      const isReadable = /\.(pdf|txt|csv)$/i.test(file.name);
      if (VP && isReadable) {
        try {
          const rawTxt = await VP.extractTextFromPdfFile(file);
          const parsed = VP.parseVisuraText(rawTxt);
          if (parsed.owners.length) {
            if (parsed.foglio && parsed.particella) VP.saveImportedVisura(parsed.foglio, parsed.particella, parsed.owners);
            const listHtml = parsed.owners.map((o) => `• <strong>${esc(o.cognome)} ${esc(o.nome)}</strong> — 🎂 ${esc(o.dob || 'n/d')} (${o.age != null ? o.age + ' anni' : 'n/d'}) · ${esc(o.flag || '')} ${esc(o.luogo || '')}`).join('<br>');
            pushMsg({
              from: 'bot',
              raw: true,
              openMaps: true,
              text: `📄 <strong>Visura analizzata sul telefono (0 token Cloud!)</strong><br>${parsed.foglio ? `<strong>Foglio ${Number(parsed.foglio)} · Particella ${esc(parsed.particella)}</strong>${parsed.mq ? ` (${esc(String(parsed.mq))} metri quadri)` : ''}<br>` : ''}${listHtml}<br><br>✅ Collegato automaticamente in <strong>Mappe → 📂 Controllati</strong>!<br>Per convertire il PDF in JPG per Google Foto, salvalo su Drive e lancia <code>openclaw_archivia_visura_pdf_to_jpg.py</code>.<br><em>— Immobiliare Giancani</em>`,
              shareText: `Visura analizzata (${file.name}): Fg.${Number(parsed.foglio || 0)} Part.${parsed.particella || ''}\n${parsed.owners.map((o) => `${o.cognome} ${o.nome} (${o.cf})`).join('\n')}\n— Immobiliare Giancani`,
            });
            return;
          }
        } catch {}
      }

      pushMsg({
        from: 'bot',
        raw: true,
        text: `✅ <strong>${esc(file.name)}</strong> registrato in chat.<br>Puoi inoltrarlo a OpenClaw via Telegram o salvarlo nella cartella Drive <strong>Catasto Favara (D514)</strong>.<br><em>— Immobiliare Giancani</em>`,
        shareText: `Documento per OpenClaw: ${file.name} (${sizeKb}) — Immobiliare Giancani`,
      });
    }

    async function handlePhotoUpload(file) {
      if (!file) return;
      const dataUrl = await compressPhoto(file);
      pushMsg({
        from: 'me',
        photo: dataUrl,
        text: `📸 Foto allegata: ${file.name}`,
        shareText: `Foto sopralluogo (${file.name}) per OpenClaw — Immobiliare Giancani`,
      });
      pushMsg({
        from: 'bot',
        raw: true,
        text: `📸 Foto ricevuta e salvata in cronologia locale! Inoltrala su Telegram o caricala nella cartella <strong>Catasto Favara (D514)</strong> / <strong>Google Foto</strong>.<br><em>— Immobiliare Giancani</em>`,
        shareText: `Foto per archivio OpenClaw: ${file.name} — Immobiliare Giancani`,
      });
    }

    // Eventi UI
    $('#ocSendBtn').onclick = handleSendText;
    $('#ocTextInp').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); handleSendText(); } });
    $('#ocInpDoc').onchange = (e) => { handleDocUpload(e.target.files?.[0]); e.target.value = ''; };
    $('#ocInpPhoto').onchange = (e) => { handlePhotoUpload(e.target.files?.[0]); e.target.value = ''; };
    $('#ocQVisura').onclick = () => $('#ocInpDoc').click();
    $('#ocQPhoto').onclick = () => $('#ocInpPhoto').click();
    $('#ocQMaps').onclick = () => { if (window.uiGoStep) window.uiGoStep(10); };
    $('#ocQStatus').onclick = async () => {
      const ok = await checkOnline();
      pushMsg({
        from: 'bot',
        raw: true,
        text: ok
          ? `🟢 <strong>OpenClaw Online</strong> su <code>${esc(cfg.url)}</code> — pronto a rispondere!<br><em>— Immobiliare Giancani</em>`
          : `🟡 <strong>OpenClaw non raggiungibile</strong> su <code>${esc(cfg.url)}</code>. Verifica che il Raspberry/PC sia acceso con Tailscale oppure usa <strong>Telegram Bot</strong>.<br><em>— Immobiliare Giancani</em>`,
      });
    };
    $('#ocBtnCfg').onclick = () => $('#ocSettings').classList.toggle('open');
    root.querySelectorAll('.oc-preset').forEach((b) => {
      b.onclick = () => { $('#ocCfgUrl').value = b.dataset.preset; };
    });
    $('#ocSaveCfg').onclick = async () => {
      cfg.url = ($('#ocCfgUrl').value || '').trim();
      saveJson(CFG_KEY, cfg);
      $('#ocSettings').classList.remove('open');
      await checkOnline();
    };
    $('#ocBtnClear').onclick = () => {
      messages = [{ from: 'bot', time: nowHHMM(), raw: true, text: 'Chat pulita ✨ — pronto per nuovi messaggi, visure e foto! — <em>Immobiliare Giancani</em>' }];
      persist();
      renderMessages();
    };

    renderMessages();
    checkOnline();
  }

  window.initOpenClawChatUI = initOpenClawChatUI;
})();
