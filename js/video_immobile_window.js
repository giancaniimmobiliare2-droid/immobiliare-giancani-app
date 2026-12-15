/* ============================================================================
 * 🎬 FINESTRA MULTI-VIDEO YOUTUBE, SELETTORE SPEZZONE CLIP & PUBBLICAZIONE STORIE
 * — Immobiliare Giancani
 * ============================================================================ */
(function () {
  'use strict';

  function fmtSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = String(s % 60).padStart(2, '0');
    return `${m}:${rem}`;
  }

  let ytState = {
    videos: [],
    activeIdx: 0,
    startSec: 0,
    durSec: 30
  };

  function getActiveVideo() {
    return ytState.videos[ytState.activeIdx] || null;
  }

  function updatePlayerSrc(autoplay) {
    const v = getActiveVideo();
    const f = document.getElementById('vpYtPlayerFrame');
    if (!v || !f) return;
    const end = ytState.startSec + ytState.durSec;
    f.src = `https://www.youtube.com/embed/${encodeURIComponent(v.videoId)}?start=${ytState.startSec}&end=${end}&rel=0&modestbranding=1&playsinline=1&controls=1${autoplay ? '&autoplay=1' : ''}`;
  }

  function refreshClipLabels() {
    const lbl = document.getElementById('vpYtClipLabel');
    const slider = document.getElementById('vpYtStartRange');
    if (slider) slider.value = String(ytState.startSec);
    if (lbl) {
      lbl.textContent = `Da ${fmtSec(ytState.startSec)} a ${fmtSec(ytState.startSec + ytState.durSec)} (${ytState.durSec}s)`;
    }
    document.querySelectorAll('.vp-yt-dur-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.dur) === ytState.durSec);
    });
  }

  window.vpSelectYouTubeVideo = function (idx) {
    if (!ytState.videos[idx]) return;
    ytState.activeIdx = idx;
    ytState.startSec = 0;
    const v = ytState.videos[idx];
    const slider = document.getElementById('vpYtStartRange');
    if (slider) {
      slider.max = String(Math.max(240, (Number(v.durataSec) || 180) + 120));
    }
    const tit = document.getElementById('vpYtPlayerTitle');
    if (tit) tit.textContent = v.titolo || 'Video Immobile';
    document.querySelectorAll('.vp-yt-thumb-btn').forEach((b, i) => {
      b.classList.toggle('active', i === idx);
    });
    refreshClipLabels();
    updatePlayerSrc(false);
  };

  window.vpShiftClipStart = function (delta) {
    const slider = document.getElementById('vpYtStartRange');
    const maxS = slider ? Number(slider.max) : 360;
    ytState.startSec = Math.max(0, Math.min(maxS, ytState.startSec + delta));
    refreshClipLabels();
    updatePlayerSrc(true);
  };

  window.vpOnClipSlider = function (val) {
    ytState.startSec = Math.max(0, parseInt(val, 10) || 0);
    refreshClipLabels();
  };

  window.vpSetClipDur = function (sec) {
    ytState.durSec = Math.min(60, Math.max(15, parseInt(sec, 10) || 30));
    refreshClipLabels();
    updatePlayerSrc(true);
  };

  window.vpPreviewClipNow = function () {
    updatePlayerSrc(true);
  };

  window.vpRenderYouTubeWindow = function (videos, imm) {
    const card = document.getElementById('vpVideoWindowCard');
    const body = document.getElementById('vpVideoWindowBody');
    if (!card || !body) return;
    card.style.display = 'block';
    ytState.videos = Array.isArray(videos) ? videos : [];
    ytState.activeIdx = 0;
    ytState.startSec = 0;

    const addPanel =
      `<div class="vp-yt-add-box">` +
        `<strong style="font-size:12px;color:#0f172a;display:block;margin-bottom:6px;">➕ Aggiungi Altro Video YouTube all'Immobile</strong>` +
        `<div class="vp-yt-add-row">` +
          `<input type="url" id="vpYtAddUrl" placeholder="Incolla link YouTube (youtu.be/... o watch?v=...)">` +
          `<button type="button" class="btn-sm" onclick="vpAddYouTubeVideo()">Aggiungi</button>` +
        `</div>` +
      `</div>`;

    if (!ytState.videos.length) {
      body.innerHTML =
        `<div class="vp-yt-empty">` +
          `<div style="font-size:32px;margin-bottom:6px;">📹</div>` +
          `<p class="muted" style="margin:0 0 10px;">Nessun video collegato al momento per questo immobile. Incolla un link qui sotto o sincronizza dal canale.</p>` +
          `<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">` +
            `<button type="button" class="btn-sm" onclick="vpRefreshYouTubeMatch()">🔄 Cerca su YouTube</button>` +
            `<button type="button" class="btn-outline" style="padding:7px 11px;font-size:12px;" onclick="vpOpenInAppBrowser('https://www.youtube.com/@immobiliaregiancani761','Canale YouTube Immobiliare Giancani')">📺 Canale YouTube</button>` +
          `</div>` +
        `</div>` + addPanel;
      return;
    }

    const v0 = ytState.videos[0];
    const maxRange = Math.max(240, (Number(v0.durataSec) || 180) + 120);
    const listHtml = ytState.videos.map((v, i) => (
      `<button type="button" class="vp-yt-thumb-btn ${i === 0 ? 'active' : ''}" onclick="vpSelectYouTubeVideo(${i})">` +
        `<img src="${v.thumbnail || ('https://i.ytimg.com/vi/' + v.videoId + '/hqdefault.jpg')}" alt="">` +
        `<span>${i + 1}. ${(v.titolo || 'Video').replace(/</g, '&lt;')}</span>` +
      `</button>`
    )).join('');

    body.innerHTML =
      `<div class="vp-yt-stage"><iframe id="vpYtPlayerFrame" title="Video Immobile YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>` +
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;">` +
        `<strong id="vpYtPlayerTitle" style="font-size:13.5px;color:#0f172a;flex:1;"></strong>` +
        `<span class="vp-yt-count">${ytState.videos.length} video</span>` +
      `</div>` +
      `<div class="vp-yt-thumbs">${listHtml}</div>` +
      `<div class="vp-yt-clip-box">` +
        `<div class="vp-yt-clip-head"><strong>✂️ Scegli la Sezione del Video per le Storie</strong><span id="vpYtClipLabel"></span></div>` +
        `<input type="range" id="vpYtStartRange" min="0" max="${maxRange}" step="5" value="0" oninput="vpOnClipSlider(this.value)" onchange="vpPreviewClipNow()">` +
        `<div class="vp-yt-shift-row">` +
          `<button type="button" class="btn-outline btn-xs" onclick="vpShiftClipStart(-15)">⏪ -15s</button>` +
          `<button type="button" class="btn-outline btn-xs" onclick="vpPreviewClipNow()">▶️ Anteprima Spezzone</button>` +
          `<button type="button" class="btn-outline btn-xs" onclick="vpShiftClipStart(15)">+15s ⏩</button>` +
        `</div>` +
        `<div class="vp-yt-dur-row">` +
          `<span>Durata clip:</span>` +
          `<button type="button" class="vp-yt-dur-btn" data-dur="15" onclick="vpSetClipDur(15)">15s</button>` +
          `<button type="button" class="vp-yt-dur-btn active" data-dur="30" onclick="vpSetClipDur(30)">30s</button>` +
          `<button type="button" class="vp-yt-dur-btn" data-dur="45" onclick="vpSetClipDur(45)">45s</button>` +
          `<button type="button" class="vp-yt-dur-btn" data-dur="60" onclick="vpSetClipDur(60)">60s</button>` +
        `</div>` +
        `<button type="button" id="btnVpPubblicaClipYt" class="btn-wa" style="margin-top:10px;width:100%;" onclick="vpPublishSelectedVideoClip()">📲 Pubblica Spezzone nelle Storie (FB • IG • Threads)</button>` +
      `</div>` + addPanel;

    const tit = document.getElementById('vpYtPlayerTitle');
    if (tit) tit.textContent = v0.titolo || 'Video Immobile';
    refreshClipLabels();
    updatePlayerSrc(false);
  };

  window.vpAddYouTubeVideo = async function () {
    const inp = document.getElementById('vpYtAddUrl');
    const url = (inp && inp.value || '').trim();
    if (!url || !window.vpSession || typeof window.vpPostApi !== 'function') return mostraToast('Incolla un link YouTube valido.');
    mostraToast('Aggiunta video YouTube in corso...');
    try {
      const res = await window.vpPostApi({
        action: 'venditore_aggiungi_video_youtube',
        username: window.vpSession.username,
        password: window.vpSession.password,
        sessionToken: window.vpSession.sessionToken || '',
        idImmobile: window.vpSession.data?.immobile?.id || '',
        youtubeUrl: url
      });
      if (res && res.ok) {
        if (inp) inp.value = '';
        window.vpSession.data.youtubeVideos = res.youtubeVideos || [];
        window.vpRenderYouTubeWindow(window.vpSession.data.youtubeVideos, window.vpSession.data.immobile);
        mostraToast('🎬 Video aggiunto! Ora puoi sceglierlo in elenco.');
      } else {
        mostraToast((res && res.error) || 'Link YouTube non valido');
      }
    } catch (e) { mostraToast('Errore: ' + e.message); }
  };

  window.vpPublishSelectedVideoClip = async function () {
    const v = getActiveVideo();
    if (!v || !window.vpSession || typeof window.vpPostApi !== 'function') return;
    if (typeof vpNextAllowedMs !== 'undefined' && vpNextAllowedMs && Date.now() < vpNextAllowedMs) {
      return mostraToast('Devi attendere la fine della pausa di 4 ore.');
    }
    const btn = document.getElementById('btnVpPubblicaClipYt');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Invio spezzone video alle Storie...'; }
    try {
      const res = await window.vpPostApi({
        action: 'venditore_pubblica_video_storia',
        username: window.vpSession.username,
        password: window.vpSession.password,
        sessionToken: window.vpSession.sessionToken || '',
        idImmobile: window.vpSession.data?.immobile?.id || '',
        videoId: v.videoId,
        titolo: v.titolo,
        startSec: ytState.startSec,
        durationSec: ytState.durSec
      });
      if (res && res.ok) {
        if (typeof vpStartTimer === 'function') vpStartTimer(res.cooldown);
        if (window.vpSession.data && window.vpSession.data.immobile) {
          window.vpSession.data.immobile.pubCount = res.pubCount || 0;
          window.vpSession.data.immobile.pubBonusViews = res.pubBonusViews || 0;
          if (typeof vpRenderPortaliAndCounter === 'function') vpRenderPortaliAndCounter(window.vpSession.data.immobile);
        }
        if (typeof vpShowCelebration === 'function') vpShowCelebration(res);
        mostraToast('🚀 Spezzone video inviato alle Storie!');
      } else {
        mostraToast((res && res.error) || 'Errore pubblicazione video');
      }
    } catch (e) {
      mostraToast('Errore invio spezzone: ' + e.message);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '📲 Pubblica Spezzone nelle Storie (FB • IG • Threads)'; }
    }
  };

  window.vpRefreshYouTubeMatch = async function () {
    if (!window.vpSession || typeof window.vpPostApi !== 'function') return;
    if (typeof window.mostraToast === 'function') window.mostraToast('🔍 Ricerca video YouTube dal catalogo...');
    try {
      const res = await window.vpPostApi({
        action: 'venditore_youtube_incrocio',
        username: window.vpSession.username,
        password: window.vpSession.password,
        sessionToken: window.vpSession.sessionToken || '',
        idImmobile: window.vpSession.data?.immobile?.id || '',
        forceSync: true
      });
      if (res && res.ok) {
        window.vpSession.data.youtubeVideos = res.youtubeVideos || [];
        window.vpRenderYouTubeWindow(window.vpSession.data.youtubeVideos, window.vpSession.data.immobile);
        if (typeof window.mostraToast === 'function') mostraToast(`🎬 Trovati ${(res.youtubeVideos || []).length} video!`);
      }
    } catch (e) { mostraToast('Errore ricerca video: ' + e.message); }
  };
})();
// — Immobiliare Giancani
