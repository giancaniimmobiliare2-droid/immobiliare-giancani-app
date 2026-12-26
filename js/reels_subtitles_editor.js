/* ============================================================================
 * 🎨 REELS SUBTITLES: STEP 2 — MOTORE ICONE IBRIDO (0-TOKEN + AI) & MINI-EDITOR
 * Tutto 100% dentro l'APK: dizionario immobiliare locale + stili grafici testi/icone
 * — Immobiliare Giancani Master
 * ============================================================================ */
(() => {
  'use strict';

  /** Dizionario locale 0-Token per parole chiave immobiliari e Reels */
  const REAL_ESTATE_ICON_DICT = [
    [/^(casa|casale|villetta|villa|villino|rustico|dimora|palazzina)$/, '🏡'],
    [/^(appartament|attico|bilocale|trilocale|quadrilocale|loft|stabile|edificio)/, '🏢'],
    [/^(mare|spiaggia|costa|litorale|san leone|realmonte|sciacca|licata|vista mare)/, '🌊'],
    [/^(piscin|idromassaggio)/, '🏊'],
    [/^(sole|luminos|luce|panoram|esposizion)/, '☀️'],
    [/^(terrazz|veranda|balcon|portico)/, '🌇'],
    [/^(giardin|terren|uliv|verde|parco|campagna)/, '🌿'],
    [/^(soggiorno|salone|living|divano)/, '🛋️'],
    [/^(cucin|sala pranzo)/, '🍳'],
    [/^(camer|lett|matrimonial)/, '🛏️'],
    [/^(bagn|doccia|serviz)/, '🚿'],
    [/^(garag|box|post.*auto|parcheggi|posto)/, '🚗'],
    [/^(metri|quadr|superfic|spazi|ampio|ampia)/, '📐'],
    [/^(chiav|consegn|subito|pront)/, '🔑'],
    [/^(contratt|rogito|notai|incaric|visur|catast|document|conformit|regolar)/, '📜'],
    [/^(mutu|banc|finanziam|tass|rate)/, '🏦'],
    [/^(euro|prezz|valor|invest|rendit|affitt|canone|caparr)/, '💶'],
    [/^(occasion|affar|ribass|esclusiv|incredibil|imperdibil|wow)/, '🔥'],
    [/^(lavor|ristruttur|nuov|pregio|luss|rifinit)/, '⭐'],
    [/^(agrigent|aragon|favara|fontanell|sicili|centr|zon|quartier|vicin)/, '📍'],
    [/^(vend|compr|acquist|accord|trattativ|giancan)/, '🤝'],
    [/^(chiam|contatt|scriv|whatsapp|messagg|telef|visita|appuntament)/, '📞']
  ];

  const PRESET_TEMPLATES = [
    { id: 'karaoke_gold', label: 'Karaoke Oro Luxury', swatch: '#f59e0b', textColor: '#ffffff', highlightBg: '#f59e0b', highlightText: '#0f172a' },
    { id: 'neon_purple', label: 'Neon TikTok Viola', swatch: '#d946ef', textColor: '#fdf4ff', highlightBg: '#c026d3', highlightText: '#ffffff' },
    { id: 'capsule_bianca', label: 'Capsule Bianca Editoriale', swatch: '#162a45', textColor: '#162a45', highlightBg: '#8b1e2d', highlightText: '#ffffff' },
    { id: 'ribbon_rosso', label: 'Ribbon Immobiliare Giancani', swatch: '#8b1e2d', textColor: '#ffffff', highlightBg: '#ffffff', highlightText: '#8b1e2d' },
    { id: 'minimal_cinema', label: 'Minimal Cinema Ombra', swatch: '#38bdf8', textColor: '#ffffff', highlightBg: '#38bdf8', highlightText: '#ffffff' },
    { id: 'sticker_pop', label: 'Sticker Fumetto 3D', swatch: '#10b981', textColor: '#0f172a', highlightBg: '#10b981', highlightText: '#ffffff' }
  ];

  const QUICK_ICONS = ['🏡', '🏢', '🌊', '☀️', '🏊', '🌇', '🌿', '🛋️', '🍳', '🛏️', '🚿', '🚗', '📐', '🔑', '📜', '🏦', '💶', '🔥', '⭐', '📍', '🤝', '📞', '✨', '📈'];

  function normalizeToken(w) {
    return String(w || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  }

  /** Passo 1 ibrido (0 token): assegna icone locali alle parole immobiliari chiave */
  function applyLocalIcons(words) {
    if (!Array.isArray(words)) return 0;
    let count = 0;
    let lastIconIdx = -4;
    words.forEach((w, idx) => {
      const clean = normalizeToken(w.word);
      if (!clean || clean.length < 3) return;
      if (idx - lastIconIdx < 2) return; // evita sovraffollamento visivo ravvicinato
      for (let i = 0; i < REAL_ESTATE_ICON_DICT.length; i++) {
        if (REAL_ESTATE_ICON_DICT[i][0].test(clean)) {
          w.icon = REAL_ESTATE_ICON_DICT[i][1];
          lastIconIdx = idx;
          count++;
          break;
        }
      }
    });
    return count;
  }

  /** Passo 2 ibrido opzionale: chiama Groq solo per concetti non mappati */
  async function enrichIconsWithGroq() {
    const st = window.__RS_STATE__;
    if (!st || !st.words.length || typeof window.rsCallRpc !== 'function') return;
    const unmapped = st.words
      .filter((w) => !w.icon && normalizeToken(w.word).length >= 4)
      .slice(0, 45)
      .map((w) => ({ idx: w.idx, word: w.word }));

    if (!unmapped.length) return { matched: 0 };
    const res = await window.rsCallRpc('suggerisciIconeReelsAI', [{ words: unmapped }]);
    if (!res || !res.successo) throw new Error(res?.messaggio || 'Errore AI icone');

    let added = 0;
    const map = res.map || {};
    Object.keys(map).forEach((k) => {
      const idx = Number(k);
      const target = st.words.find((w) => Number(w.idx) === idx) || st.words[idx];
      if (target && map[k]) {
        target.icon = String(map[k]).trim().slice(0, 4);
        added++;
      }
    });
    return { matched: added };
  }

  function renderWordEditorBox() {
    const box = document.getElementById('rsWordEditBox');
    const st = window.__RS_STATE__;
    if (!box || !st) return;

    if (!st.words.length || st.selectedIdx < 0 || !st.words[st.selectedIdx]) {
      box.innerHTML = '<div class="muted" style="font-size:11px;">👆 Tocca una parola nella lista qui sotto per correggere il testo o cambiare/togliere l\'icona.</div>';
      return;
    }

    const idx = st.selectedIdx;
    const w = st.words[idx];
    const safeWord = String(w.word || '').replace(/"/g, '&quot;');
    const safeIcon = String(w.icon || '').replace(/"/g, '&quot;');

    box.innerHTML = `
      <div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:12px;padding:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:6px;">
          <strong style="font-size:12px;color:#5b21b6;">✏️ Parola #${idx + 1} (${w.start.toFixed(2)}s - ${w.end.toFixed(2)}s)</strong>
          <div style="display:flex;gap:4px;">
            <button type="button" id="rsPrevWordBtn" class="btn btn-sm" style="padding:3px 8px;width:auto;font-size:11px;">⬅️</button>
            <button type="button" id="rsNextWordBtn" class="btn btn-sm" style="padding:3px 8px;width:auto;font-size:11px;">➡️</button>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 84px auto;gap:6px;margin-bottom:8px;">
          <input id="rsEditWordText" type="text" value="${safeWord}" placeholder="Testo parola" style="padding:7px;border:1px solid #94a3b8;border-radius:8px;font-weight:700;">
          <input id="rsEditWordIcon" type="text" value="${safeIcon}" placeholder="Emoji" style="padding:7px;border:1px solid #94a3b8;border-radius:8px;text-align:center;font-size:16px;">
          <button type="button" id="rsClearWordIconBtn" class="btn btn-sm" style="background:#fee2e2;color:#991b1b;border-color:#fca5a5;width:auto;padding:0 9px;">🗑️</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:4px;">
          ${QUICK_ICONS.map((ic) => `<button type="button" data-pick-ic="${ic}" style="border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:3px 6px;font-size:15px;cursor:pointer;">${ic}</button>`).join('')}
        </div>
      </div>
    `;

    const inpWord = document.getElementById('rsEditWordText');
    const inpIcon = document.getElementById('rsEditWordIcon');
    const syncAndRefresh = () => {
      w.word = inpWord.value.trim() || w.word;
      w.icon = inpIcon.value.trim();
      st.fullText = st.words.map((x) => x.word).join(' ');
      if (typeof window.rsRefreshUI === 'function') window.rsRefreshUI();
    };

    inpWord.addEventListener('input', syncAndRefresh);
    inpIcon.addEventListener('input', syncAndRefresh);
    document.getElementById('rsClearWordIconBtn')?.addEventListener('click', () => {
      inpIcon.value = '';
      syncAndRefresh();
    });
    box.querySelectorAll('[data-pick-ic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inpIcon.value = btn.dataset.pickIc;
        syncAndRefresh();
      });
    });
    document.getElementById('rsPrevWordBtn')?.addEventListener('click', () => {
      if (idx > 0) selectWordAt(idx - 1);
    });
    document.getElementById('rsNextWordBtn')?.addEventListener('click', () => {
      if (idx < st.words.length - 1) selectWordAt(idx + 1);
    });
  }

  function selectWordAt(idx) {
    const st = window.__RS_STATE__;
    if (!st || !st.words[idx]) return;
    st.selectedIdx = idx;
    const vid = document.getElementById('rsVideoEl');
    if (vid) vid.currentTime = st.words[idx].start;
    if (typeof window.rsRefreshUI === 'function') window.rsRefreshUI();
    renderWordEditorBox();
  }

  function mountMiniEditor() {
    const slot = document.getElementById('rsMiniEditorSlot');
    const st = window.__RS_STATE__;
    if (!slot || !st) return;

    slot.innerHTML = `
      <div style="background:#f5f3ff;border:1.5px solid #c4b5fd;border-radius:14px;padding:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:12.5px;color:#4c1d95;">🎨 Step 2 — Mini-Editor Icone, Grafiche & Rifinitura</strong>
          <span style="font-size:10.5px;background:#ede9fe;color:#5b21b6;padding:2px 7px;border-radius:99px;font-weight:700;">Ibrido 0-Token</span>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
          <button type="button" id="btnRsAutoIconsLocal" class="btn btn-sm" style="background:#059669;color:#fff;border-color:#059669;">🎯 Icone Immobiliari (0 Token)</button>
          <button type="button" id="btnRsAutoIconsAI" class="btn btn-sm" style="background:#7c3aed;color:#fff;border-color:#7c3aed;">✨ Raffina Icone AI (Groq)</button>
          <button type="button" id="btnRsClearAllIcons" class="btn btn-sm" style="background:#fff;color:#b91c1c;border-color:#fca5a5;">🧹 Togli Tutte le Icone</button>
          <button type="button" id="btnRsManualWords" class="btn btn-sm" style="background:#fff;color:#0f172a;border-color:#cbd5e1;">📝 Testo Manuale Veloce</button>
        </div>

        <div id="rsEditorStatus" class="muted" style="font-size:11px;font-weight:700;margin-bottom:8px;"></div>

        <div style="margin-bottom:10px;">
          <strong style="font-size:11.5px;color:#1e293b;display:block;margin-bottom:5px;">🖼️ Grafica Sottotitoli (Stile Testo & Box):</strong>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${PRESET_TEMPLATES.map((p) => `<button type="button" data-rs-preset="${p.id}" style="border:1.5px solid #cbd5e1;background:#fff;border-radius:10px;padding:5px 8px;font-size:11px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:4px;"><span style="width:10px;height:10px;border-radius:50%;background:${p.swatch};display:inline-block;"></span>${p.label}</button>`).join('')}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          <div>
            <label style="font-size:11px;font-weight:700;display:block;margin-bottom:2px;">🎭 Grafica Icone</label>
            <select id="rsSelIconStyle" style="width:100%;padding:6px;border-radius:8px;border:1px solid #cbd5e1;font-size:12px;">
              <option value="badge_glow">Cerchio Luminoso Premium</option>
              <option value="vettore_3d">Icone Grafiche Vettoriali 3D</option>
              <option value="pill_vetro">Capsula Vetro Dark + Oro</option>
              <option value="emoji_puro">Emoji Grande Pulita</option>
            </select>
          </div>
          <div>
            <label style="font-size:11px;font-weight:700;display:block;margin-bottom:2px;">📍 Posizione & Animazione</label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
              <select id="rsSelIconPos" style="padding:6px;border-radius:8px;border:1px solid #cbd5e1;font-size:11.5px;">
                <option value="top">Sopra</option>
                <option value="side">Accanto</option>
              </select>
              <select id="rsSelAnimMode" style="padding:6px;border-radius:8px;border:1px solid #cbd5e1;font-size:11.5px;">
                <option value="pop">Pop</option>
                <option value="fade">Fade</option>
                <option value="slide">Slide</option>
              </select>
            </div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <div>
            <label style="font-size:11px;font-weight:700;display:block;margin-bottom:2px;">🔤 Font Testo</label>
            <select id="rsSelFont" style="width:100%;padding:6px;border-radius:8px;border:1px solid #cbd5e1;font-size:12px;">
              <option value="Montserrat">Montserrat Bold</option>
              <option value="Impact">Impact Reels</option>
              <option value="Poppins">Poppins Modern</option>
              <option value="Georgia">Georgia Elegante</option>
              <option value="Arial Black">Arial Black Heavy</option>
            </select>
          </div>
          <div>
            <label style="font-size:11px;font-weight:700;display:block;margin-bottom:2px;">🎨 Colori (Testo / Box / Attiva)</label>
            <div style="display:flex;gap:6px;align-items:center;">
              <input id="rsColText" type="color" value="${st.style.textColor}" title="Colore testo" style="flex:1;height:30px;border:1px solid #cbd5e1;border-radius:6px;">
              <input id="rsColHiBg" type="color" value="${st.style.highlightBg}" title="Sfondo parola attiva" style="flex:1;height:30px;border:1px solid #cbd5e1;border-radius:6px;">
              <input id="rsColHiTxt" type="color" value="${st.style.highlightText}" title="Testo parola attiva" style="flex:1;height:30px;border:1px solid #cbd5e1;border-radius:6px;">
            </div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px;">
          <div>
            <label style="font-size:10.5px;font-weight:700;">📏 Dim. <span id="rsValSize">${st.style.fontSize}</span>px</label>
            <input id="rsRngSize" type="range" min="26" max="62" value="${st.style.fontSize}" style="width:100%;">
          </div>
          <div>
            <label style="font-size:10.5px;font-weight:700;">↕️ Pos. <span id="rsValY">${Math.round(st.style.yRatio * 100)}</span>%</label>
            <input id="rsRngY" type="range" min="18" max="88" value="${Math.round(st.style.yRatio * 100)}" style="width:100%;">
          </div>
          <div>
            <label style="font-size:10.5px;font-weight:700;">🔢 Parole: <span id="rsValChunk">${st.style.wordsPerChunk}</span></label>
            <input id="rsRngChunk" type="range" min="1" max="5" value="${st.style.wordsPerChunk}" style="width:100%;">
          </div>
        </div>

        <div id="rsWordEditBox"></div>
      </div>
    `;

    const msgEl = document.getElementById('rsEditorStatus');
    const setMsg = (txt, col = '#059669') => {
      if (msgEl) { msgEl.style.color = col; msgEl.textContent = txt; }
    };

    // Eventi Pulsanti Icone
    document.getElementById('btnRsAutoIconsLocal')?.addEventListener('click', () => {
      if (!st.words.length) { setMsg('⚠️ Trascrivi prima un video o inserisci un testo.', '#b45309'); return; }
      const n = applyLocalIcons(st.words);
      if (typeof window.rsRefreshUI === 'function') window.rsRefreshUI();
      renderWordEditorBox();
      setMsg(`✅ Applicate ${n} icone immobiliari locali a 0 token!`);
    });

    document.getElementById('btnRsAutoIconsAI')?.addEventListener('click', async () => {
      if (!st.words.length) { setMsg('⚠️ Trascrivi prima un video o inserisci un testo.', '#b45309'); return; }
      const btn = document.getElementById('btnRsAutoIconsAI');
      btn.disabled = true;
      setMsg('⏳ Analisi concetti chiave con Groq AI...', '#1d4ed8');
      try {
        const out = await enrichIconsWithGroq();
        if (typeof window.rsRefreshUI === 'function') window.rsRefreshUI();
        renderWordEditorBox();
        setMsg(`✨ AI completata: +${out?.matched || 0} nuove icone contestuali applicate!`);
      } catch (e) {
        setMsg('❌ ' + (e.message || e), '#dc2626');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('btnRsClearAllIcons')?.addEventListener('click', () => {
      st.words.forEach((w) => { w.icon = ''; });
      if (typeof window.rsRefreshUI === 'function') window.rsRefreshUI();
      renderWordEditorBox();
      setMsg('🧹 Tutte le icone rimosse.', '#64748b');
    });

    document.getElementById('btnRsManualWords')?.addEventListener('click', () => {
      const sample = st.fullText || 'Villa vista mare con terrazzo e piscina ad Agrigento cento metri quadri subito chiavi';
      const typed = window.prompt('Inserisci o modifica le parole del Reel (verranno sincronizzate in automatico):', sample);
      if (!typed) return;
      const parts = typed.trim().replace(/\b(m²|m2|mq\.?)\b/gi, 'metri quadri').split(/\s+/).filter(Boolean);
      const totDur = st.duration > 1 ? st.duration : Math.max(4, parts.length * 0.48);
      const step = totDur / Math.max(1, parts.length);
      st.words = parts.map((word, idx) => ({
        idx,
        word,
        start: Number((idx * step).toFixed(2)),
        end: Number(((idx + 0.92) * step).toFixed(2)),
        icon: ''
      }));
      st.fullText = parts.join(' ');
      if (!st.duration) st.duration = totDur;
      const n = applyLocalIcons(st.words);
      selectWordAt(0);
      setMsg(`✅ Create ${parts.length} parole con ${n} icone automatiche (0 token)!`);
    });

    // Eventi Preset Grafici
    slot.querySelectorAll('[data-rs-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = PRESET_TEMPLATES.find((x) => x.id === btn.dataset.rsPreset);
        if (!p) return;
        st.style.preset = p.id;
        st.style.textColor = p.textColor;
        st.style.highlightBg = p.highlightBg;
        st.style.highlightText = p.highlightText;
        document.getElementById('rsColText').value = p.textColor;
        document.getElementById('rsColHiBg').value = p.highlightBg;
        document.getElementById('rsColHiTxt').value = p.highlightText;
        slot.querySelectorAll('[data-rs-preset]').forEach((b) => { b.style.borderColor = '#cbd5e1'; b.style.background = '#fff'; });
        btn.style.borderColor = '#7c3aed';
        btn.style.background = '#f3e8ff';
        if (typeof window.rsRefreshUI === 'function') window.rsRefreshUI();
      });
    });

    // Controlli singoli stile
    const bindVal = (id, fn) => document.getElementById(id)?.addEventListener('input', (e) => { fn(e.target.value); if (typeof window.rsRefreshUI === 'function') window.rsRefreshUI(); });
    bindVal('rsSelIconStyle', (v) => { st.style.iconStyle = v; });
    bindVal('rsSelIconPos', (v) => { st.style.iconPos = v; });
    bindVal('rsSelAnimMode', (v) => { st.style.animMode = v; });
    bindVal('rsSelFont', (v) => { st.style.fontFamily = v; });
    bindVal('rsColText', (v) => { st.style.textColor = v; });
    bindVal('rsColHiBg', (v) => { st.style.highlightBg = v; });
    bindVal('rsColHiTxt', (v) => { st.style.highlightText = v; });
    bindVal('rsRngSize', (v) => { st.style.fontSize = Number(v); document.getElementById('rsValSize').textContent = v; });
    bindVal('rsRngY', (v) => { st.style.yRatio = Number(v) / 100; document.getElementById('rsValY').textContent = v; });
    bindVal('rsRngChunk', (v) => { st.style.wordsPerChunk = Number(v); document.getElementById('rsValChunk').textContent = v; });

    renderWordEditorBox();
  }

  document.addEventListener('DOMContentLoaded', () => {
    mountMiniEditor();

    // Applica automaticamente le icone immobiliari locali appena finisce la trascrizione Step 1
    window.addEventListener('rs:transcribed', () => {
      const st = window.__RS_STATE__;
      if (!st) return;
      const n = applyLocalIcons(st.words);
      if (st.words.length) st.selectedIdx = 0;
      if (typeof window.rsRefreshUI === 'function') window.rsRefreshUI();
      renderWordEditorBox();
      const msgEl = document.getElementById('rsEditorStatus');
      if (msgEl) {
        msgEl.style.color = '#059669';
        msgEl.textContent = `🎯 Motore ibrido attivo: ${n} icone immobiliari applicate a 0 token! Puoi cambiare grafica o rifinire ogni parola.`;
      }
    });

    window.addEventListener('rs:wordSelected', () => {
      renderWordEditorBox();
    });
  });
})();
