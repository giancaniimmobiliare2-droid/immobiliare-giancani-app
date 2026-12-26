/* ============================================================================
 * 📑 UNIONE MULTI-FILE (PDF + JPG + PNG) IN UN UNICO FILE PDF (100% OFFLINE)
 * Usa pdf-lib.min.js locale • Salva opzionalmente su Google Drive
 * — Immobiliare Giancani
 * ============================================================================ */
(() => {
  'use strict';

  function fileToArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = (e) => resolve(e.target.result);
      r.onerror = () => reject(new Error('Errore lettura ' + (file.name || 'file')));
      r.readAsArrayBuffer(file);
    });
  }

  function imgFileToJpegBytes(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onerror = () => reject(new Error('Errore lettura immagine ' + file.name));
      r.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Immagine non valida: ' + file.name));
        img.onload = () => {
          const maxW = 1650;
          let w = img.width;
          let h = img.height;
          if (w > maxW) { h = Math.round((h * maxW) / w); w = maxW; }
          const cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          cv.toBlob(async (blob) => {
            if (!blob) { reject(new Error('Errore conversione JPEG')); return; }
            resolve({ bytes: await blob.arrayBuffer(), w, h });
          }, 'image/jpeg', 0.85);
        };
        img.src = ev.target.result;
      };
      r.readAsDataURL(file);
    });
  }

  function uint8ToBase64(uint8) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < uint8.length; i += chunk) {
      binary += String.fromCharCode.apply(null, uint8.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  /**
   * Unisce un array di File (PDF, JPG, PNG) in un unico PDF A4 pulito.
   * Restituisce { blob, base64, fileName, totalPages, sizeKb }
   */
  window.unificaFilesInUnicoPdf = async function (files, baseTitle) {
    if (!window.PDFLib || !window.PDFLib.PDFDocument) {
      throw new Error('Libreria PDF non disponibile. Ricarica l\'app.');
    }
    const list = Array.from(files || []).filter(Boolean);
    if (!list.length) throw new Error('Nessun file da unificare.');

    const { PDFDocument } = window.PDFLib;
    const mergedPdf = await PDFDocument.create();
    mergedPdf.setTitle(String(baseTitle || 'Fascicolo Documenti — Immobiliare Giancani'));
    mergedPdf.setAuthor('Immobiliare Giancani');

    const A4_W = 595.28;
    const A4_H = 841.89;
    const MARGIN = 24;

    for (const file of list) {
      const name = String(file.name || '').toLowerCase();
      const isPdf = file.type === 'application/pdf' || name.endsWith('.pdf');
      if (isPdf) {
        const ab = await fileToArrayBuffer(file);
        const srcPdf = await PDFDocument.load(ab, { ignoreEncryption: true });
        const copied = await mergedPdf.copyPages(srcPdf, srcPdf.getPageIndices());
        copied.forEach((p) => mergedPdf.addPage(p));
      } else {
        const { bytes, w, h } = await imgFileToJpegBytes(file);
        const jpgImg = await mergedPdf.embedJpg(bytes);
        const page = mergedPdf.addPage([A4_W, A4_H]);
        const maxW = A4_W - MARGIN * 2;
        const maxH = A4_H - MARGIN * 2;
        const scale = Math.min(maxW / w, maxH / h);
        const drawW = w * scale;
        const drawH = h * scale;
        page.drawImage(jpgImg, {
          x: (A4_W - drawW) / 2,
          y: (A4_H - drawH) / 2,
          width: drawW,
          height: drawH
        });
      }
    }

    const pdfBytes = await mergedPdf.save();
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const safeTitle = String(baseTitle || 'Fascicolo_Documenti').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, '_').slice(0, 65);
    const fileName = `FASCICOLO_${safeTitle}.pdf`;
    return {
      blob,
      base64: 'data:application/pdf;base64,' + uint8ToBase64(pdfBytes),
      fileName,
      totalPages: mergedPdf.getPageCount(),
      sizeKb: Math.max(1, Math.round(pdfBytes.byteLength / 1024))
    };
  };

  window.scaricaBlobPdfLocale = function (blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'Fascicolo_Giancani.pdf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
})();
