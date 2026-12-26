/* ============================================================================
 * 🎬 REELS SUBTITLES: STEP 3 — ESPORTAZIONE BURN-IN FINALE (100% IN-APP APK)
 * Rendering on-device Canvas 30fps + Audio Originale WebAudio + MediaRecorder
 * + Salvataggio/Condivisione nativa su Android (Reels / TikTok / Storie / WhatsApp)
 * — Immobiliare Giancani Master
 * ============================================================================ */
(() => {
  'use strict';

  let activeExportCancel = null;
  let lastExport = null; // { blob, url, filename, mimeType, ext }

  function saveBlobAnchor(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 400);
  }

  async function saveViaCapacitorIfAvailable(blob, filename) {
    const cap = window.Capacitor;
    const Fs = cap?.Plugins?.Filesystem;
    if (!Fs || typeof Fs.writeFile !== 'function') return null;

    const ab = await blob.arrayBuffer();
    const u8 = new Uint8Array(ab);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    const b64 = btoa(bin);
    const dirs = ['DOCUMENTS', 'CACHE', 'DATA'];
    for (const dir of dirs) {
      try {
        const res = await Fs.writeFile({
          path: filename,
          data: b64,
          directory: dir
        });
        if (res && res.uri) return { uri: res.uri, directory: dir };
      } catch {}
    }
    return null;
  }

  function drawBrandWatermark(ctx, W, H) {
    ctx.save();
    ctx.font = '800 18px "Montserrat", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = '— Immobiliare Giancani';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect((W - tw) / 2 - 14, 24, tw + 28, 32, 99);
    else ctx.rect((W - tw) / 2 - 14, 24, tw + 28, 32);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.fillText(label, W / 2, 40);
    ctx.restore();
  }

  async function runBurnInExport(opts) {
    const st = window.__RS_STATE__;
    if (!st || !st.videoUrl) throw new Error('Carica prima un video nello Step 1.');
    if (typeof window.rsDrawCanvasFrame !== 'function') throw new Error('Motore Canvas non disponibile.');

    const { hdMode, addBrand, onProgress } = opts;
    const isVert = (() => {
      const pVid = document.getElementById('rsVideoEl');
      return !pVid || (pVid.videoHeight || 1920) >= (pVid.videoWidth || 1080);
    })();

    const W = hdMode ? (isVert ? 720 : 1280) : (isVert ? 540 : 640);
    const H = hdMode ? (isVert ? 1280 : 720) : (isVert ? 960 : 360);
    const baseW = isVert ? 540 : 640;
    const fontScale = W / baseW;

    const expCanvas = document.createElement('canvas');
    expCanvas.width = W;
    expCanvas.height = H;
    const ctx = expCanvas.getContext('2d');

    const expVid = document.createElement('video');
    expVid.src = st.videoUrl;
    expVid.playsInline = true;
    expVid.preload = 'auto';
    expVid.muted = false;
    expVid.volume = 1.0;

    await new Promise((resolve, reject) => {
      expVid.oncanplaythrough = resolve;
      expVid.onloadeddata = () => setTimeout(resolve, 120);
      expVid.onerror = () => reject(new Error('Impossibile decodificare il video per export.'));
      setTimeout(resolve, 4000);
    });

    const duration = Number(expVid.duration || st.duration || 0);
    if (!duration || !isFinite(duration)) throw new Error('Durata video non valida.');

    const stream = expCanvas.captureStream(30);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let audioCtx = null;
    try {
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      const dest = audioCtx.createMediaStreamDestination();
      const srcNode = audioCtx.createMediaElementSource(expVid);
      const gain = audioCtx.createGain();
      gain.gain.value = 1.0;
      srcNode.connect(gain);
      gain.connect(dest);
      dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    } catch {}

    const mimeCandidates = [
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    const mimeType = mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: hdMode ? 4200000 : 2800000 } : undefined);
    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const origFontSize = st.style.fontSize;
    st.style.fontSize = Math.round(origFontSize * fontScale);

    let cancelled = false;
    let rafId = null;
    let timerId = null;

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (timerId) clearInterval(timerId);
        st.style.fontSize = origFontSize;
        try { expVid.pause(); expVid.removeAttribute('src'); expVid.load(); } catch {}
        try { stream.getTracks().forEach((t) => t.stop()); } catch {}
        if (audioCtx) audioCtx.close().catch(() => {});
        activeExportCancel = null;
      };

      activeExportCancel = () => {
        cancelled = true;
        try { if (recorder.state === 'recording') recorder.stop(); } catch {}
        cleanup();
        reject(new Error('Esportazione annullata dall\'utente.'));
      };

      recorder.onstop = () => {
        cleanup();
        if (cancelled) return;
        const usedMime = mimeType || 'video/webm';
        const ext = usedMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: usedMime });
        if (!blob.size) {
          reject(new Error('Output video vuoto (codec non supportato su questo dispositivo).'));
          return;
        }
        const filename = `Reel_Giancani_Sub_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`;
        const url = URL.createObjectURL(blob);
        onProgress(100, `✅ Video pronto (${(blob.size / (1024 * 1024)).toFixed(2)} MB)!`);
        resolve({ blob, url, filename, mimeType: usedMime, ext, duration });
      };

      recorder.onerror = (ev) => {
        cleanup();
        reject(new Error(ev?.error?.message || 'Errore MediaRecorder durante export'));
      };

      const renderFrame = () => {
        if (cancelled) return;
        const t = expVid.currentTime || 0;
        window.rsDrawCanvasFrame(expVid, expCanvas, t);
        if (addBrand) drawBrandWatermark(ctx, W, H);
        const pct = Math.min(98, Math.round((t / duration) * 98));
        onProgress(pct, `🎬 Rendering & Audio Burn-in: ${t.toFixed(1)}s / ${duration.toFixed(1)}s (${pct}%)`);
        if (expVid.ended || t >= duration - 0.04) {
          if (recorder.state === 'recording') recorder.stop();
          return;
        }
        rafId = requestAnimationFrame(renderFrame);
      };

      expVid.currentTime = 0;
      expVid.onended = () => {
        if (!cancelled && recorder.state === 'recording') {
          setTimeout(() => { try { if (recorder.state === 'recording') recorder.stop(); } catch {} }, 120);
        }
      };

      recorder.start(250);
      expVid.play().then(() => {
        rafId = requestAnimationFrame(renderFrame);
        timerId = setInterval(() => {
          if (!cancelled && !expVid.paused) {
            window.rsDrawCanvasFrame(expVid, expCanvas, expVid.currentTime || 0);
            if (addBrand) drawBrandWatermark(ctx, W, H);
          }
        }, 120);
      }).catch((err) => {
        cleanup();
        reject(new Error('Play export bloccato: ' + (err?.message || err)));
      });
    });
  }

  function mountExportPanel() {
    const card = document.getElementById('reelsSubsCard');
    if (!card || document.getElementById('rsExportPanel')) return;

    const panel = document.createElement('div');
    panel.id = 'rsExportPanel';
    panel.style.cssText = 'margin-top:12px;background:#ecfdf5;border:1.5px solid #6ee7b7;border-radius:14px;padding:10px;';
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong style="font-size:12.5px;color:#065f46;">🎬 Step 3 — Esportazione Video Burn-in (In-App)</strong>
        <span style="font-size:10.5px;background:#d1fae5;color:#065f46;padding:2px 7px;border-radius:99px;font-weight:700;">100% Locale</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:8px;font-size:11.5px;color:#0f172a;font-weight:700;">
        <label style="display:flex;align-items:center;gap:5px;cursor:pointer;">
          <input id="rsChkExportHD" type="checkbox" checked> Qualità HD (720p)
        </label>
        <label style="display:flex;align-items:center;gap:5px;cursor:pointer;">
          <input id="rsChkExportBrand" type="checkbox" checked> Firma "— Immobiliare Giancani"
        </label>
      </div>
      <div style="display:flex;gap:6px;">
        <button id="btnRsExportVideo" type="button" class="btn btn-emerald" style="flex:1;background:#059669;color:#fff;border-color:#059669;">🎬 Esporta Video Finale con Sottotitoli</button>
        <button id="btnRsCancelExport" type="button" class="btn btn-sm" style="display:none;width:auto;background:#fee2e2;color:#991b1b;border-color:#fca5a5;">✖ Annulla</button>
      </div>
      <div id="rsExportProgressWrap" style="display:none;margin-top:8px;">
        <div style="height:8px;background:#cbd5e1;border-radius:99px;overflow:hidden;">
          <div id="rsExportProgressBar" style="height:100%;width:0%;background:#059669;transition:width 0.15s;"></div>
        </div>
        <div id="rsExportMsg" class="muted" style="font-size:11px;font-weight:700;margin-top:4px;"></div>
      </div>
      <div id="rsExportResultBox" style="display:none;margin-top:10px;background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:8px;">
        <video id="rsExportPreviewVid" controls playsinline style="width:100%;max-height:300px;border-radius:8px;background:#000;"></video>
        <div id="rsExportMeta" style="font-size:11px;color:#334155;font-weight:700;margin:6px 0;"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button id="btnRsDownloadFinal" type="button" class="btn btn-sm" style="background:#162a45;color:#fff;border-color:#162a45;">⬇️ Salva sul Telefono</button>
          <button id="btnRsShareFinal" type="button" class="btn btn-sm" style="background:#8b1e2d;color:#fff;border-color:#8b1e2d;">📤 Condividi Reels / TikTok</button>
        </div>
      </div>
    `;

    card.appendChild(panel);

    const btnExp = document.getElementById('btnRsExportVideo');
    const btnCancel = document.getElementById('btnRsCancelExport');
    const wrap = document.getElementById('rsExportProgressWrap');
    const bar = document.getElementById('rsExportProgressBar');
    const msg = document.getElementById('rsExportMsg');
    const resBox = document.getElementById('rsExportResultBox');
    const resVid = document.getElementById('rsExportPreviewVid');
    const resMeta = document.getElementById('rsExportMeta');

    btnCancel?.addEventListener('click', () => {
      if (typeof activeExportCancel === 'function') activeExportCancel();
    });

    btnExp?.addEventListener('click', async () => {
      const hdMode = !!document.getElementById('rsChkExportHD')?.checked;
      const addBrand = !!document.getElementById('rsChkExportBrand')?.checked;
      btnExp.disabled = true;
      btnCancel.style.display = 'inline-block';
      wrap.style.display = 'block';
      resBox.style.display = 'none';
      bar.style.width = '2%';
      msg.style.color = '#065f46';
      msg.textContent = '⏳ Inizializzazione encoder video + audio originale...';

      if (lastExport && lastExport.url) {
        URL.revokeObjectURL(lastExport.url);
        lastExport = null;
      }

      try {
        const out = await runBurnInExport({
          hdMode,
          addBrand,
          onProgress: (pct, txt) => {
            bar.style.width = `${pct}%`;
            msg.textContent = txt;
          }
        });
        lastExport = out;
        window.__RS_LAST_EXPORT__ = out;
        resVid.src = out.url;
        resMeta.textContent = `📁 ${out.filename} • ${(out.blob.size / (1024 * 1024)).toFixed(2)} MB • ${out.duration.toFixed(1)}s (${out.ext.toUpperCase()})`;
        resBox.style.display = 'block';
      } catch (e) {
        msg.style.color = '#dc2626';
        msg.textContent = '❌ ' + (e.message || e);
      } finally {
        btnExp.disabled = false;
        btnCancel.style.display = 'none';
      }
    });

    document.getElementById('btnRsDownloadFinal')?.addEventListener('click', async () => {
      if (!lastExport) return;
      saveBlobAnchor(lastExport.url, lastExport.filename);
      const saved = await saveViaCapacitorIfAvailable(lastExport.blob, lastExport.filename);
      msg.style.color = '#059669';
      msg.textContent = saved
        ? `✅ Salvato nel telefono (${saved.directory}/${lastExport.filename}) — Immobiliare Giancani`
        : `✅ Download avviato: ${lastExport.filename} — Immobiliare Giancani`;
    });

    document.getElementById('btnRsShareFinal')?.addEventListener('click', async () => {
      if (!lastExport) return;
      try {
        const fileObj = new File([lastExport.blob], lastExport.filename, { type: lastExport.mimeType });
        if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
          await navigator.share({
            files: [fileObj],
            title: 'Reel Immobiliare Giancani',
            text: 'Nuovo Reel realizzato con Immobiliare Giancani Master — Immobiliare Giancani'
          });
          return;
        }
        const saved = await saveViaCapacitorIfAvailable(lastExport.blob, lastExport.filename);
        const Share = window.Capacitor?.Plugins?.Share;
        if (saved && Share && typeof Share.share === 'function') {
          await Share.share({
            title: 'Reel Immobiliare Giancani',
            text: 'Nuovo Reel pronto — Immobiliare Giancani',
            url: saved.uri
          });
          return;
        }
        saveBlobAnchor(lastExport.url, lastExport.filename);
      } catch (e) {
        if (e && e.name !== 'AbortError') {
          msg.style.color = '#b45309';
          msg.textContent = '⚠️ Condivisione: ' + (e.message || e);
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', mountExportPanel);
})();
