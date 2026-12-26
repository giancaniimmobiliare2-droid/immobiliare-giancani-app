/* ============================================================================
 * 🎙️ REELS SUBTITLES & WORD-LEVEL KARAOKE ENGINE (STEP 1)
 * Tutto 100% interno all'APK: Upload Video -> Audio WAV 16kHz -> Groq Whisper ->
 * Anteprima Canvas Word-Level Karaoke Sincronizzata
 * — Immobiliare Giancani Master
 * ============================================================================ */
(() => {
  'use strict';

  const RS_STATE = {
    videoFile: null,
    videoUrl: '',
    duration: 0,
    words: [],        // [{ idx, word, start, end, icon }]
    fullText: '',
    selectedIdx: -1,
    rafId: null,
    style: {
      preset: 'karaoke_gold',    // karaoke_gold | neon_purple | capsule_bianca | ribbon_rosso | minimal_cinema | sticker_pop
      iconStyle: 'badge_glow',   // emoji_puro | badge_glow | pill_vetro | vettore_3d
      iconPos: 'top',            // top | side
      animMode: 'pop',           // pop | fade | slide
      fontFamily: 'Montserrat',
      fontSize: 42,
      textColor: '#ffffff',
      highlightBg: '#f59e0b',
      highlightText: '#0f172a',
      yRatio: 0.76,
      wordsPerChunk: 3
    }
  };

  window.__RS_STATE__ = RS_STATE;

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

  /** Estrae la traccia audio dal video e la codifica in WAV Mono 16kHz leggerissimo */
  async function extractWav16kBase64(videoFile) {
    const ab = await videoFile.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const tmpCtx = new AudioCtx();
    const decoded = await tmpCtx.decodeAudioData(ab.slice(0));
    await tmpCtx.close().catch(() => {});

    const targetRate = 16000;
    const maxSamples = Math.min(decoded.duration, 90) * targetRate; // cap sicuro 90s per payload GAS
    const offline = new OfflineAudioContext(1, Math.max(1, Math.floor(maxSamples)), targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);

    // Costruisce header WAV PCM 16-bit
    const dataLen = samples.length * 2;
    const buf = new ArrayBuffer(44 + dataLen);
    const view = new DataView(buf);
    const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataLen, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataLen, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      offset += 2;
    }

    const u8 = new Uint8Array(buf);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return {
      base64Audio: 'data:audio/wav;base64,' + btoa(bin),
      sizeKb: Math.round(u8.length / 1024),
      duration: decoded.duration
    };
  }

  /** Raggruppa le parole in blocchi di N parole per il Karaoke */
  function buildChunks(words, perChunk) {
    const chunks = [];
    for (let i = 0; i < words.length; i += perChunk) {
      const slice = words.slice(i, i + perChunk);
      if (!slice.length) continue;
      chunks.push({
        start: slice[0].start,
        end: slice[slice.length - 1].end + 0.15,
        words: slice
      });
    }
    return chunks;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fill();
  }

  /** Disegna icone vettoriali nitide su Canvas per i concetti chiave immobiliari */
  function drawVectorConceptIcon(ctx, icon, r) {
    if (icon === '🏡' || icon === '🏠' || icon === '🏢') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.56);
      ctx.lineTo(r * 0.55, -r * 0.05);
      ctx.lineTo(r * 0.38, -r * 0.05);
      ctx.lineTo(r * 0.38, r * 0.48);
      ctx.lineTo(-r * 0.38, r * 0.48);
      ctx.lineTo(-r * 0.38, -r * 0.05);
      ctx.lineTo(-r * 0.55, -r * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8b1e2d';
      ctx.fillRect(-r * 0.12, r * 0.1, r * 0.24, r * 0.38);
      return true;
    }
    if (icon === '☀️') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      for (let a = 0; a < 8; a++) {
        const ang = (Math.PI * 2 * a) / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r * 0.44, Math.sin(ang) * r * 0.44);
        ctx.lineTo(Math.cos(ang) * r * 0.64, Math.sin(ang) * r * 0.64);
        ctx.stroke();
      }
      return true;
    }
    if (icon === '🌊' || icon === '🏊') {
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      [-r * 0.16, r * 0.16].forEach((yy) => {
        ctx.beginPath();
        ctx.moveTo(-r * 0.48, yy);
        ctx.quadraticCurveTo(-r * 0.22, yy - r * 0.22, 0, yy);
        ctx.quadraticCurveTo(r * 0.22, yy + r * 0.22, r * 0.48, yy);
        ctx.stroke();
      });
      return true;
    }
    if (icon === '🔑') {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(-r * 0.24, 0, r * 0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.02, 0);
      ctx.lineTo(r * 0.5, 0);
      ctx.lineTo(r * 0.5, r * 0.2);
      ctx.moveTo(r * 0.28, 0);
      ctx.lineTo(r * 0.28, r * 0.18);
      ctx.stroke();
      return true;
    }
    return false;
  }

  function renderSubIcon(ctx, icon, cx, cy, st, elapsed) {
    if (!icon) return;
    const p = Math.min(1, Math.max(0, elapsed / 0.2));
    let scale = 1;
    let alpha = 1;
    let dy = 0;
    if (st.animMode === 'pop') scale = 0.65 + 0.42 * Math.sin(p * Math.PI * 0.85);
    else if (st.animMode === 'fade') alpha = 0.25 + 0.75 * p;
    else if (st.animMode === 'slide') { dy = (1 - p) * 14; alpha = 0.35 + 0.65 * p; }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy + dy);
    ctx.scale(scale, scale);

    const r = Math.round(st.fontSize * 0.74);
    if (st.iconStyle === 'badge_glow' || st.iconStyle === 'vettore_3d') {
      const grad = ctx.createLinearGradient(-r, -r, r, r);
      grad.addColorStop(0, st.highlightBg || '#f59e0b');
      grad.addColorStop(1, '#8b1e2d');
      ctx.shadowColor = st.highlightBg || '#f59e0b';
      ctx.shadowBlur = 14;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (st.iconStyle === 'pill_vetro') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      ctx.strokeStyle = st.highlightBg || '#f59e0b';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, -r * 1.15, -r * 0.85, r * 2.3, r * 1.7, r * 0.85);
      ctx.stroke();
    }

    const drewVec = st.iconStyle === 'vettore_3d' && drawVectorConceptIcon(ctx, icon, r);
    if (!drewVec) {
      ctx.font = `${Math.round(st.fontSize * (st.iconStyle === 'emoji_puro' ? 1.3 : 0.96))}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, 0, 2);
    }
    ctx.restore();
  }

  /** Disegna il frame corrente del video + grafiche testi/icone diverse (Step 1 + Step 2) */
  window.rsDrawCanvasFrame = function (videoEl, canvasEl, t) {
    if (!canvasEl || !videoEl) return;
    const ctx = canvasEl.getContext('2d');
    const W = canvasEl.width;
    const H = canvasEl.height;
    ctx.clearRect(0, 0, W, H);

    if (videoEl.readyState >= 2) {
      const vw = videoEl.videoWidth || W;
      const vh = videoEl.videoHeight || H;
      const scale = Math.max(W / vw, H / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx.drawImage(videoEl, (W - dw) / 2, (H - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);
    }

    const chunks = buildChunks(RS_STATE.words, RS_STATE.style.wordsPerChunk);
    const activeChunk = chunks.find((c) => t >= c.start && t <= c.end);
    if (!activeChunk) return;

    const st = RS_STATE.style;
    const preset = st.preset || 'karaoke_gold';
    const isItalic = preset === 'minimal_cinema' ? 'italic ' : '';
    ctx.save();
    ctx.font = `${isItalic}900 ${st.fontSize}px "${st.fontFamily}", "Segoe UI", sans-serif`;
    ctx.textBaseline = 'middle';

    const gap = 12;
    const widths = activeChunk.words.map((w) => ctx.measureText(w.word.toUpperCase()).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
    const centerY = H * st.yRatio;
    const activeWordObj = activeChunk.words.find((w) => t >= w.start && t <= w.end && w.icon)
      || activeChunk.words.find((w) => t >= w.start && t <= w.end)
      || activeChunk.words.find((w) => w.icon);
    const hasSideIcon = !!(activeWordObj && activeWordObj.icon && st.iconPos === 'side');
    const sideOffset = hasSideIcon ? Math.round(st.fontSize * 0.72) : 0;
    const blockCenterX = W / 2 + sideOffset;
    const boxLeft = blockCenterX - totalW / 2 - 20;
    const boxTop = centerY - st.fontSize * 0.78;
    const boxW = totalW + 40;
    const boxH = st.fontSize * 1.56;

    // Sfondo grafico in base al preset selezionato
    if (preset === 'karaoke_gold') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
      drawRoundedRect(ctx, boxLeft, boxTop, boxW, boxH, 16);
    } else if (preset === 'neon_purple') {
      ctx.save();
      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(17, 10, 38, 0.84)';
      drawRoundedRect(ctx, boxLeft, boxTop, boxW, boxH, 18);
      ctx.strokeStyle = '#d946ef';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    } else if (preset === 'capsule_bianca') {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      drawRoundedRect(ctx, boxLeft, boxTop, boxW, boxH, 26);
      ctx.restore();
    } else if (preset === 'ribbon_rosso') {
      ctx.save();
      ctx.fillStyle = 'rgba(139, 30, 45, 0.92)';
      drawRoundedRect(ctx, boxLeft - 4, boxTop, boxW + 8, boxH, 12);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(boxLeft + 8, boxTop + boxH - 5, boxW - 16, 4);
      ctx.restore();
    }

    // Icona contestuale sopra o accanto al sottotitolo
    if (activeWordObj && activeWordObj.icon) {
      const ix = hasSideIcon ? Math.max(46, boxLeft - st.fontSize * 0.92) : blockCenterX;
      const iy = hasSideIcon ? centerY : Math.max(48, centerY - st.fontSize * 1.48);
      renderSubIcon(ctx, activeWordObj.icon, ix, iy, st, t - activeWordObj.start);
      ctx.font = `${isItalic}900 ${st.fontSize}px "${st.fontFamily}", "Segoe UI", sans-serif`;
    }

    // Render parole con grafica dedicata
    let curX = blockCenterX - totalW / 2;
    activeChunk.words.forEach((w, i) => {
      const isActive = t >= w.start && t <= w.end;
      const wordUpper = w.word.toUpperCase();
      const ww = widths[i];
      const prog = isActive ? Math.min(1, Math.max(0, (t - w.start) / 0.14)) : 1;
      const wordScale = (isActive && st.animMode === 'pop') ? (1 + 0.08 * Math.sin(prog * Math.PI)) : 1;

      ctx.save();
      ctx.translate(curX + ww / 2, centerY);
      ctx.scale(wordScale, wordScale);

      if (preset === 'sticker_pop') {
        ctx.fillStyle = isActive ? st.highlightBg : 'rgba(255,255,255,0.96)';
        drawRoundedRect(ctx, -ww / 2 - 9, -st.fontSize * 0.56, ww + 18, st.fontSize * 1.12, 12);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      } else if (isActive && preset !== 'minimal_cinema') {
        ctx.fillStyle = st.highlightBg;
        drawRoundedRect(ctx, -ww / 2 - 8, -st.fontSize * 0.56, ww + 16, st.fontSize * 1.12, 10);
      }

      ctx.textAlign = 'center';
      if (preset === 'minimal_cinema' || preset === 'karaoke_gold' || preset === 'neon_purple') {
        ctx.strokeStyle = 'rgba(0,0,0,0.88)';
        ctx.lineWidth = preset === 'minimal_cinema' ? 5 : 4;
        if (!isActive || preset === 'minimal_cinema') ctx.strokeText(wordUpper, 0, 0);
      }

      let fg = st.textColor;
      if (preset === 'capsule_bianca') fg = isActive ? st.highlightText : '#162a45';
      else if (preset === 'sticker_pop') fg = isActive ? st.highlightText : '#0f172a';
      else if (preset === 'minimal_cinema') fg = isActive ? st.highlightBg : st.textColor;
      else if (isActive) fg = st.highlightText;

      ctx.fillStyle = fg;
      ctx.fillText(wordUpper, 0, 0);
      ctx.restore();
      curX += ww + gap;
    });
    ctx.restore();
  };

  function renderWordsChips() {
    const box = document.getElementById('rsWordsList');
    if (!box) return;
    if (!RS_STATE.words.length) {
      box.innerHTML = '<div class="muted" style="font-size:11.5px;">Carica un video e premi "Trascrivi Voce (Word-Level)" oppure usa il Mini-Editor qui sopra.</div>';
      return;
    }
    box.innerHTML = RS_STATE.words.map((w, idx) => {
      const sel = RS_STATE.selectedIdx === idx;
      const border = sel ? '2px solid #7c3aed' : '1px solid #cbd5e1';
      const bg = sel ? '#f3e8ff' : '#fff';
      return `<button type="button" data-rs-word="${idx}" style="border:${border};background:${bg};border-radius:8px;padding:4px 7px;font-size:11.5px;cursor:pointer;">`
        + `${w.icon ? `<span style="margin-right:3px;">${esc(w.icon)}</span>` : ''}`
        + `<strong>${esc(w.word)}</strong> <span style="color:#64748b;font-size:10px;">${w.start.toFixed(2)}s</span>`
        + `</button>`;
    }).join('');

    box.querySelectorAll('[data-rs-word]').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.rsWord);
        RS_STATE.selectedIdx = idx;
        const w = RS_STATE.words[idx];
        const vid = document.getElementById('rsVideoEl');
        if (vid && w) {
          vid.currentTime = w.start;
          window.rsDrawCanvasFrame(vid, document.getElementById('rsPreviewCanvas'), w.start);
        }
        renderWordsChips();
        window.dispatchEvent(new CustomEvent('rs:wordSelected', { detail: { idx } }));
      };
    });
  }

  window.rsCallRpc = callRpc;
  window.rsRefreshUI = () => {
    renderWordsChips();
    const vid = document.getElementById('rsVideoEl');
    const cv = document.getElementById('rsPreviewCanvas');
    if (vid && cv) window.rsDrawCanvasFrame(vid, cv, vid.currentTime || 0);
  };

  function startPreviewLoop() {
    if (RS_STATE.rafId) cancelAnimationFrame(RS_STATE.rafId);
    const vid = document.getElementById('rsVideoEl');
    const cv = document.getElementById('rsPreviewCanvas');
    const seek = document.getElementById('rsSeekRange');
    const timeLbl = document.getElementById('rsTimeLabel');
    const tick = () => {
      if (vid && cv) {
        window.rsDrawCanvasFrame(vid, cv, vid.currentTime || 0);
        if (seek && RS_STATE.duration > 0) seek.value = String(Math.round(((vid.currentTime || 0) / RS_STATE.duration) * 1000));
        if (timeLbl) timeLbl.textContent = `${(vid.currentTime || 0).toFixed(1)}s / ${(RS_STATE.duration || 0).toFixed(1)}s`;
      }
      if (vid && !vid.paused && !vid.ended) {
        RS_STATE.rafId = requestAnimationFrame(tick);
      }
    };
    RS_STATE.rafId = requestAnimationFrame(tick);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const inp = document.getElementById('inpReelsSubVideo');
    const vid = document.getElementById('rsVideoEl');
    const cv = document.getElementById('rsPreviewCanvas');
    const stEl = document.getElementById('rsStatusMsg');
    const btnTranscribe = document.getElementById('btnRsTranscribe');
    const btnPlayPause = document.getElementById('btnRsPlayPause');
    const seek = document.getElementById('rsSeekRange');
    if (!inp || !vid || !cv) return;

    inp.addEventListener('change', () => {
      const f = inp.files?.[0];
      if (!f) return;
      RS_STATE.videoFile = f;
      if (RS_STATE.videoUrl) URL.revokeObjectURL(RS_STATE.videoUrl);
      RS_STATE.videoUrl = URL.createObjectURL(f);
      vid.src = RS_STATE.videoUrl;
      vid.onloadedmetadata = () => {
        RS_STATE.duration = vid.duration || 0;
        const isVert = (vid.videoHeight || 1920) >= (vid.videoWidth || 1080);
        cv.width = isVert ? 540 : 640;
        cv.height = isVert ? 960 : 360;
        vid.currentTime = 0.05;
        setTimeout(() => window.rsDrawCanvasFrame(vid, cv, 0.05), 120);
        if (stEl) {
          stEl.style.color = '#059669';
          stEl.textContent = `✅ Video caricato (${(RS_STATE.duration).toFixed(1)}s). Premi "🎙️ Trascrivi Voce (Word-Level)".`;
        }
      };
    });

    btnTranscribe?.addEventListener('click', async () => {
      if (!RS_STATE.videoFile) {
        if (stEl) { stEl.style.color = '#b45309'; stEl.textContent = '⚠️ Seleziona prima un video dal telefono.'; }
        return;
      }
      const orig = btnTranscribe.textContent;
      btnTranscribe.disabled = true;
      btnTranscribe.textContent = '⏳ Estrazione audio...';
      if (stEl) { stEl.style.color = '#1d4ed8'; stEl.textContent = '⏳ Estrazione audio WAV 16kHz dal video in corso...'; }

      try {
        const wav = await extractWav16kBase64(RS_STATE.videoFile);
        btnTranscribe.textContent = '⏳ Groq Whisper Word-Level...';
        if (stEl) stEl.textContent = `⏳ Trascrizione parola per parola (${wav.sizeKb} KB)...`;
        const res = await callRpc('trascriviAudioWhisperWordLevel', [{ base64Audio: wav.base64Audio, mimeType: 'audio/wav', language: 'it' }]);
        if (!res || !res.successo) throw new Error(res?.messaggio || 'Trascrizione non riuscita');
        RS_STATE.words = Array.isArray(res.words) ? res.words : [];
        RS_STATE.fullText = res.text || '';
        renderWordsChips();
        window.rsDrawCanvasFrame(vid, cv, vid.currentTime || 0);
        if (stEl) {
          stEl.style.color = '#059669';
          stEl.textContent = `✅ Trascritte ${RS_STATE.words.length} parole con timestamp precisi! Premi ▶️ Play per l'anteprima Karaoke.`;
        }
        window.dispatchEvent(new CustomEvent('rs:transcribed', { detail: { words: RS_STATE.words, text: RS_STATE.fullText } }));
      } catch (e) {
        if (stEl) { stEl.style.color = '#dc2626'; stEl.textContent = '❌ ' + (e.message || e); }
      } finally {
        btnTranscribe.disabled = false;
        btnTranscribe.textContent = orig;
      }
    });

    btnPlayPause?.addEventListener('click', () => {
      if (!RS_STATE.videoUrl) return;
      if (vid.paused) {
        vid.play();
        btnPlayPause.textContent = '⏸️ Pausa';
        startPreviewLoop();
      } else {
        vid.pause();
        btnPlayPause.textContent = '▶️ Play Anteprima';
      }
    });

    vid.addEventListener('ended', () => {
      if (btnPlayPause) btnPlayPause.textContent = '▶️ Play Anteprima';
    });

    seek?.addEventListener('input', () => {
      if (!RS_STATE.duration) return;
      const t = (Number(seek.value) / 1000) * RS_STATE.duration;
      vid.currentTime = t;
      window.rsDrawCanvasFrame(vid, cv, t);
      const timeLbl = document.getElementById('rsTimeLabel');
      if (timeLbl) timeLbl.textContent = `${t.toFixed(1)}s / ${RS_STATE.duration.toFixed(1)}s`;
    });

    renderWordsChips();
  });
})();
