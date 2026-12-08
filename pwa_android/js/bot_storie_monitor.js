(function () {
  if (window.__giancaniMonitor0840Init) return;
  window.__giancaniMonitor0840Init = true;

  var FEED_URLS = [
    "https://raw.githubusercontent.com/giancaniimmobiliare2-droid/tv-immobiliare-giancani/main/storie_oggi.json",
    "https://giancaniimmobiliare2-droid.github.io/tv-immobiliare-giancani/storie_oggi.json"
  ];

  var _lastData = null;
  var _activeFilter = "tutti";

  function esc(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function pillChannel(label, statusVal, linkUrl) {
    var st = String(statusVal || "N/D");
    var isOk = st.indexOf("OK") === 0;
    var isErr = st.indexOf("ERR") === 0;
    var bg = isOk ? "#dcfce7" : (isErr ? "#fee2e2" : "#fef3c7");
    var fg = isOk ? "#166534" : (isErr ? "#991b1b" : "#92400e");
    var icon = isOk ? "✅" : (isErr ? "❌" : "⏳");
    var titleAttr = esc(label + ": " + st);
    var text = icon + " " + esc(label) + (isErr ? " (" + esc(st.slice(0, 26)) + ")" : (isOk ? "" : " (" + esc(st) + ")"));
    if (linkUrl && isOk) {
      return '<a href="' + esc(linkUrl) + '" target="_blank" rel="noopener" title="' + titleAttr + '" style="display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:700;text-decoration:none;background:' + bg + ';color:' + fg + ';border:1px solid rgba(0,0,0,0.08);">' + text + " ↗</a>";
    }
    return '<span title="' + titleAttr + '" style="display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:700;background:' + bg + ';color:' + fg + ';border:1px solid rgba(0,0,0,0.08);">' + text + "</span>";
  }

  function renderMonitor(data) {
    _lastData = data;
    var box = document.getElementById("graficheBotStorieMonitor");
    if (!box) return;

    var storie = Array.isArray(data && data.storie) ? data.storie : [];
    var nonCaricati = Array.isArray(data && data.non_caricati) ? data.non_caricati : [];
    var caricatiOk = [];
    var conErrori = [];

    storie.forEach(function (it) {
      var hasErr = Boolean(it.ha_errori) ||
        ["status_fb", "status_antonio", "status_ig", "status_yt", "status_tg_canale"].some(function (k) {
          return String(it[k] || "").indexOf("ERR") === 0;
        });
      if (hasErr) conErrori.push(it);
      else caricatiOk.push(it);
    });

    var totNonCaricati = nonCaricati.length + conErrori.length;

    var html = '' +
      '<div style="background:#0f172a;color:#f8fafc;border-radius:16px;padding:14px;margin:12px 0;border:1px solid rgba(212,175,55,0.45);box-shadow:0 8px 22px rgba(15,23,42,0.18);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
          '<div>' +
            '<strong style="font-size:14px;color:#f5d06c;">📡 Stato Bot 08:00 — Dove Sono Stati Caricati</strong>' +
            '<div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">Aggiornato: ' + esc((data && data.aggiornato) || "Mai") + ' • Totale previsti: ' + esc((data && data.totale_previsti) || (storie.length + nonCaricati.length)) + ' • ' + (data && data.completato ? "✅ Giornata completata" : "⏳ In corso ogni 30 min") + '</div>' +
          '</div>' +
          '<button type="button" id="btnRefreshBotMonitor0840" style="background:#d97706;color:#fff;border:none;border-radius:10px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;">🔄 Aggiorna Stato</button>' +
        '</div>' +

        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;">' +
          '<button type="button" data-mon-tab="caricati" style="text-align:left;padding:8px 10px;border-radius:12px;border:1.5px solid ' + (_activeFilter === "caricati" ? "#22c55e" : "rgba(34,197,94,0.35)") + ';background:rgba(34,197,94,0.14);color:#bbf7d0;cursor:pointer;">' +
            '<div style="font-size:11px;font-weight:700;">✅ CARICATI</div>' +
            '<div style="font-size:18px;font-weight:900;color:#fff;">' + caricatiOk.length + '</div>' +
          '</button>' +
          '<button type="button" data-mon-tab="non_caricati" style="text-align:left;padding:8px 10px;border-radius:12px;border:1.5px solid ' + (_activeFilter === "non_caricati" ? "#f87171" : "rgba(248,113,113,0.35)") + ';background:rgba(239,68,68,0.14);color:#fecaca;cursor:pointer;">' +
            '<div style="font-size:11px;font-weight:700;">❌ / ⏳ NON CARICATI</div>' +
            '<div style="font-size:18px;font-weight:900;color:#fff;">' + totNonCaricati + '</div>' +
          '</button>' +
          '<button type="button" data-mon-tab="tutti" style="text-align:left;padding:8px 10px;border-radius:12px;border:1.5px solid ' + (_activeFilter === "tutti" ? "#38bdf8" : "rgba(56,189,248,0.35)") + ';background:rgba(14,165,233,0.14);color:#bae6fd;cursor:pointer;">' +
            '<div style="font-size:11px;font-weight:700;">📋 TUTTI (CANALI)</div>' +
            '<div style="font-size:18px;font-weight:900;color:#fff;">' + (storie.length + nonCaricati.length) + '</div>' +
          '</button>' +
        '</div>' +

        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">' +
          '<a href="https://www.facebook.com/stories/234931856561526" target="_blank" rel="noopener" style="background:#1d4ed8;color:#fff;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;text-decoration:none;">📘 Pagina FB</a>' +
          '<a href="https://www.facebook.com/stories/108297671444008" target="_blank" rel="noopener" style="background:#2563eb;color:#fff;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;text-decoration:none;">👤 Antonio FB</a>' +
          '<a href="https://www.instagram.com/giancani_immobiliare/" target="_blank" rel="noopener" style="background:#db2777;color:#fff;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;text-decoration:none;">📸 Instagram</a>' +
          '<a href="https://www.youtube.com/@immobiliaregiancani761/shorts" target="_blank" rel="noopener" style="background:#dc2626;color:#fff;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;text-decoration:none;">🎬 YouTube</a>' +
          '<a href="https://t.me/immobiliaregiancani" target="_blank" rel="noopener" style="background:#0284c7;color:#fff;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;text-decoration:none;">📣 Telegram</a>' +
          '<a href="https://www.immobiliaregiancani.it/storie-immobiliari/" target="_blank" rel="noopener" style="background:#d97706;color:#fff;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;text-decoration:none;">🌐 Sito Web</a>' +
        '</div>' +

        '<div style="max-height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:2px;">';

    if (_activeFilter === "tutti" || _activeFilter === "caricati") {
      var listaMostra = _activeFilter === "caricati" ? caricatiOk : storie;
      if (!listaMostra.length) {
        html += '<div style="background:rgba(255,255,255,0.06);padding:10px;border-radius:10px;font-size:12px;color:#cbd5e1;">Nessun immobile ancora caricato oggi (avvio automatico alle 08:00).</div>';
      } else {
        listaMostra.forEach(function (it) {
          var badgeErr = it.ha_errori ? '<span style="background:#dc2626;color:#fff;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:800;">⚠️ Parziale</span>' : '<span style="background:#16a34a;color:#fff;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:800;">✅ Caricato</span>';
          html += '' +
            '<div style="background:#1e293b;border:1px solid rgba(148,163,184,0.25);border-radius:12px;padding:10px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;margin-bottom:6px;">' +
                '<div style="font-size:12.5px;font-weight:800;color:#fff;">[' + esc(it.ora || "--:--") + '] ' + esc(it.titolo) + '</div>' +
                badgeErr +
              '</div>' +
              '<div style="display:flex;flex-wrap:wrap;gap:5px;">' +
                pillChannel("FB Pagina", it.status_fb || "OK", it.link_fb) +
                pillChannel("Antonio FB", it.status_antonio || "OK", it.link_antonio) +
                pillChannel("Instagram", it.status_ig || "OK", it.link_ig) +
                pillChannel("YouTube", it.status_yt || "OK", it.link_yt) +
                pillChannel("Telegram", it.status_tg_canale || "In attesa", it.link_tg_canale) +
                '<a href="https://www.immobiliaregiancani.it/storie-immobiliari/" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:700;text-decoration:none;background:#dcfce7;color:#166534;">✅ Sito Web ↗</a>' +
              '</div>' +
            '</div>';
        });
      }
    }

    if (_activeFilter === "tutti" || _activeFilter === "non_caricati") {
      if (_activeFilter === "non_caricati" && !conErrori.length && !nonCaricati.length) {
        html += '<div style="background:rgba(34,197,94,0.16);padding:10px;border-radius:10px;font-size:12px;color:#bbf7d0;">🎉 Tutti gli immobili di oggi risultano caricati senza errori!</div>';
      }
      conErrori.forEach(function (it) {
        if (_activeFilter === "non_caricati") {
          html += '' +
            '<div style="background:rgba(220,38,38,0.18);border:1px solid rgba(248,113,113,0.45);border-radius:12px;padding:10px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">' +
                '<strong style="font-size:12.5px;color:#fecaca;">❌ ' + esc(it.titolo) + '</strong>' +
                '<span style="font-size:11px;color:#fca5a5;">' + esc(it.ora) + '</span>' +
              '</div>' +
              '<div style="display:flex;flex-wrap:wrap;gap:5px;">' +
                pillChannel("FB Pagina", it.status_fb, it.link_fb) +
                pillChannel("Antonio FB", it.status_antonio, it.link_antonio) +
                pillChannel("Instagram", it.status_ig, it.link_ig) +
                pillChannel("YouTube", it.status_yt, it.link_yt) +
                pillChannel("Telegram", it.status_tg_canale, it.link_tg_canale) +
              '</div>' +
            '</div>';
        }
      });
      nonCaricati.forEach(function (nc) {
        html += '' +
          '<div style="background:rgba(245,158,11,0.12);border:1px solid rgba(251,191,36,0.35);border-radius:12px;padding:9px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
            '<span style="font-size:12.5px;font-weight:700;color:#fde68a;">⏳ ' + esc(nc.titolo) + '</span>' +
            '<span style="font-size:11px;font-weight:700;color:#fcd34d;white-space:nowrap;">' + esc(nc.motivo || "Non caricato (in coda)") + '</span>' +
          '</div>';
      });
    }

    html += '</div></div>';
    box.innerHTML = html;

    var btnRef = document.getElementById("btnRefreshBotMonitor0840");
    if (btnRef) btnRef.onclick = function () { fetchBotMonitor0840(true); };
    box.querySelectorAll("[data-mon-tab]").forEach(function (b) {
      b.onclick = function () {
        _activeFilter = b.getAttribute("data-mon-tab") || "tutti";
        if (_lastData) renderMonitor(_lastData);
      };
    });
  }

  function fetchBotMonitor0840(showMsg) {
    var box = document.getElementById("graficheBotStorieMonitor");
    if (box && !box.innerHTML) {
      box.innerHTML = '<div style="background:#0f172a;color:#94a3b8;padding:12px;border-radius:14px;margin:10px 0;font-size:12.5px;">⏳ Caricamento lista Caricato / Non Caricato dal bot delle 08:00...</div>';
    }
    var idx = 0;
    function tryNext() {
      if (idx >= FEED_URLS.length) {
        if (box) box.innerHTML = '<div style="background:#0f172a;color:#fca5a5;padding:12px;border-radius:14px;margin:10px 0;font-size:12.5px;">⚠️ Impossibile leggere lo stato live del bot. Controlla la connessione e premi Aggiorna.</div>';
        return;
      }
      var u = FEED_URLS[idx++] + "?t=" + Date.now();
      fetch(u, { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) {
          renderMonitor(d);
          if (showMsg && typeof window.showToast === "function") window.showToast("📡 Stato bot 08:00 aggiornato!");
        })
        .catch(tryNext);
    }
    tryNext();
  }

  function hookButtons() {
    var btn1 = document.getElementById("btnRefreshGrafiche0840");
    if (btn1 && !btn1.dataset.monHooked) {
      btn1.dataset.monHooked = "1";
      btn1.addEventListener("click", function () { fetchBotMonitor0840(false); });
    }
    var tile = document.getElementById("tileGrafiche0840");
    if (tile && !tile.dataset.monHooked) {
      tile.dataset.monHooked = "1";
      tile.addEventListener("click", function () { setTimeout(function () { fetchBotMonitor0840(false); }, 250); });
    }
    var subBtn = document.querySelector('[data-ins-sub="grafiche0840"]');
    if (subBtn && !subBtn.dataset.monHooked) {
      subBtn.dataset.monHooked = "1";
      subBtn.addEventListener("click", function () { setTimeout(function () { fetchBotMonitor0840(false); }, 200); });
    }
  }

  function init() {
    hookButtons();
    fetchBotMonitor0840(false);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
