// ══════════════════════════════════════════════════════════════════════════════
// 🏷️🤝 CRM VENDITORI (CACCIATORI + MEMORIA 30GG) & ACQUIRENTI (INCROCIO SMART)
// Integrazione completa nell'App Unificata Immobiliare Giancani.
// Rispetta rigorosamente:
// - Estrazione testi da Colonna F
// - Regola Memoria Contatti 30 Giorni con normalizzaTelefonoChiave (+39 / 0039)
// - Dicitura "metri quadri" per esteso
// - Personal branding obbligatorio in chiusura: — Immobiliare Giancani
// ══════════════════════════════════════════════════════════════════════════════

export const WEBHOOK_CACCIATORI = 'https://script.google.com/macros/s/AKfycbwEeH82YCSoOc-KRZx6pSQa_k3Kb5i252_Ajljlo20IOBinGiqA1E0ZE_2gKljHpLu3/exec';
export const DEFAULT_YT_PRESENTAZIONE = 'https://www.youtube.com/watch?v=TsdEk3Y9ewc';
export const GIORNI_SCADENZA_MEMORIA = 15;
export const MS_30_GIORNI = GIORNI_SCADENZA_MEMORIA * 24 * 60 * 60 * 1000;
export const ORDINE_COMUNI_TARGET = ['Favara', 'Aragona', 'Agrigento', 'Comitini', 'Porto Empedocle', 'Siculiana', 'Realmonte'];

export const TEMPLATES_BREVI_WA = {
  v1: `👋 {{SALUTO_ORARIO}}, {{NOME_SALUTO}}! Sono Antonio Giancani dell'agenzia *Immobiliare Giancani* 📍 (Corso Vittorio Veneto 151, Favara).

🔎 Ho letto il Suo annuncio {{FRASE_FONTE}} e Le scrivo perché abbiamo *degli interessati e possibili acquirenti* che cercano una soluzione con queste caratteristiche:

{{RIEPILOGO_IMMOBILE}}

🤝 Se ha piacere di risolvere la vendita in modo rapido e sicuro (anche in collaborazione con UniCredit RE Services), qui può vedere in 1 minuto come lavoriamo:
🔗 https://tv-immobiliare-giancani.pages.dev/venditoriVistaVerticale.html

📞 Resto volentieri a disposizione al 320 166 7156.
— Immobiliare Giancani`,

  v2: `👋 {{SALUTO_ORARIO}}, {{NOME_SALUTO}}! Sono Antonio Giancani dell'agenzia *Immobiliare Giancani* 📍 (Corso Vittorio Veneto 151, Favara).

🔎 Ho letto il Suo annuncio {{FRASE_FONTE}} e Le scrivo perché abbiamo *degli interessati e possibili acquirenti* in ricerca in zona che potrebbero valutare proprio un immobile come il Suo:

{{RIEPILOGO_IMMOBILE}}

🤝 Se desidera valutare un supporto concreto per la vendita (visite selezionate, promozione e gestione documenti in sicurezza anche con UniCredit RE Services), può vedere i nostri servizi in 1 minuto qui:
🔗 https://tv-immobiliare-giancani.pages.dev/venditoriVistaVerticale.html

📞 Le farebbe piacere sentirci 2 minuti? Mi trova al 320 166 7156.
— Immobiliare Giancani`,

  v3: `👋 {{SALUTO_ORARIO}}, {{NOME_SALUTO}}! Sono Antonio Giancani dell'agenzia *Immobiliare Giancani* 📍 (Corso Vittorio Veneto 151, Favara).

🔎 Ho letto il Suo annuncio {{FRASE_FONTE}} e stiamo seguendo *degli interessati e possibili acquirenti* seriamente orientati su questa zona:

{{RIEPILOGO_IMMOBILE}}

🤝 Mi piacerebbe capire se l'immobile è ancora disponibile e mostrarLe come possiamo aiutarLa a venderlo al miglior valore, senza perdite di tempo:
🔗 https://tv-immobiliare-giancani.pages.dev/venditoriVistaVerticale.html

📞 A disposizione al 320 166 7156.
— Immobiliare Giancani`
};

export const DEFAULT_TEMPLATE_PRESENTAZIONE_WA = TEMPLATES_BREVI_WA.v2;

export const INDICE_PORTALI_MINORI = [
  { nome: 'Subito.it (Favara & Provincia AG — Solo Privati)', tipo: 'Leader Privati Sicilia', url: 'https://www.subito.it/annunci-sicilia/vendita/immobili/agrigento/?order=datedesc&f=p' },
  { nome: 'CasaDaPrivato.it', tipo: 'Solo Privati 100%', url: 'https://www.casadaprivato.it/annunci-vendita/immobili/agrigento-provincia' },
  { nome: 'ClickCase.it', tipo: 'Specializzato Privati', url: 'https://www.clickcase.it/vendita-case-agrigento.htm' },
  { nome: 'Bakeca.it Agrigento', tipo: 'Annunci Gratuiti', url: 'https://agrigento.bakeca.it/annunci/vendita-case/' },
  { nome: 'Cambiocasa.it', tipo: 'Annunci Case AG', url: 'https://www.cambiocasa.it/vendita/case/agrigento/' },
  { nome: 'Vivastreet.it Agrigento', tipo: 'Classificati Gratuiti', url: 'https://www.vivastreet.it/vendita-immobili/agrigento' },
  { nome: 'TuttoAnnunci.org AG', tipo: 'Bacheca Storica Free', url: 'https://www.tuttoannunci.org/agrigento/immobili-case_vendita.html' },
  { nome: 'Facebook Marketplace', tipo: 'Social Local', url: 'https://www.facebook.com/marketplace/category/propertyforsale' },
  { nome: 'PCase.it Agrigento', tipo: 'Portale Verticale', url: 'https://www.pcase.it/vendita/agrigento/' },
  { nome: 'Caasa.it Favara/AG', tipo: 'Meta-Aggregatore AI', url: 'https://www.caasa.it/agrigento/favara/in-vendita.html' },
  { nome: 'Trovit Case Favara', tipo: 'Aggregatore Multi-Sito', url: 'https://case.trovit.it/vendita-casa-favara' },
  { nome: 'Immobiliare.it (Ordinati per Modifica)', tipo: 'Monitoraggio Ribassi', url: 'https://www.immobiliare.it/vendita-case/agrigento-provincia/?criterio=dataModifica&ordine=desc' },
  { nome: 'Idealista.it (Favara & Provincia AG)', tipo: 'Nuovi Annunci & Privati', url: 'https://www.idealista.it/vendita-case/agrigento-provincia/?ordine=pubblicazione-desc' },
  { nome: 'Casa.it (Favara & Provincia AG)', tipo: 'Nuovi Annunci & Privati', url: 'https://www.casa.it/vendita/residenziale/agrigento/?sortType=date_desc' },
  { nome: 'Astalegale.net Tribunale AG', tipo: 'Aste & Saldo e Stralcio', url: 'https://www.astalegale.net/Immobili/Ricerca?provincia=AG' }
];

const SEED_ACQUIRENTI = [
  {
    id: 'ACQ-SEED-1',
    nome: 'Famiglia Lombardo',
    telefono: '320 000 1122',
    email: '',
    comune: 'Favara',
    tipologia: 'Appartamento',
    budgetMax: 135000,
    mqMin: 110,
    urgenza: '🔥 Pronto (Mutuo già approvato)',
    note: 'Cerca appartamento luminoso con 3 camere e cucina abitabile, piano basso o ascensore.'
  },
  {
    id: 'ACQ-SEED-2',
    nome: 'Dott. Giuseppe Bellavia',
    telefono: '338 000 3344',
    email: '',
    comune: 'Agrigento',
    tipologia: 'Villa',
    budgetMax: 320000,
    mqMin: 160,
    urgenza: '⚡ Ricerca attiva',
    note: 'Interessato a villa o villetta indipendente zona San Leone / Villaggio Mosè / Favara.'
  },
  {
    id: 'ACQ-SEED-3',
    nome: 'Sara & Marco Vaccaro',
    telefono: '347 000 5566',
    email: '',
    comune: 'Aragona',
    tipologia: 'Casa Indipendente',
    budgetMax: 95000,
    mqMin: 90,
    urgenza: '💼 Investimento / Prima Casa',
    note: 'Valuta sia Aragona che Favara o Comitini, anche da riammodernare leggermente.'
  }
];

function safeMq(str) {
  if (!str) return '';
  return String(str)
    .replace(/\b(\d+(?:[.,]\d+)?)\s*(?:m\s*²|m2|mq\.?|MQ\.?)\b/gi, '$1 metri quadri')
    .replace(/\b(?:mq\.?|m²|m2)\b/gi, 'metri quadri')
    .trim();
}

export function pulisciDescrizioneAnnuncioInApp(str) {
  if (!str) return '';
  let out = safeMq(str);
  out = out
    .replace(/\s*[—\-–•|]*\s*immobiliare\s+giancani\.?\s*/gi, ' ')
    .replace(/[^\S\n]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[\s—\-–]+$/g, '')
    .trim();
  return out;
}

const REGEX_NO_AGENZIA_APP = /\b(?:no(?:\s+ad?)?|senza|astenersi|non\s+(?:si\s+)?(?:accettano|voglio|desidero)|escluse)\s+(?:telemarketing|intermediari|agenzi[ae])\b/gi;
const REGEX_NON_AG_IMMOBILIARE_APP = /\b(?:unit[aà]|compless[oi]|ben[ei]|mercat[oi]|valor[ei]|settor[ei]|patrimoni[oi]|credit[oi]|asset)\s+immobiliare\b/gi;
const REGEX_CRM_O_AGENZIA_APP = /\b(?:agenzia\s+immobiliare|studio\s+di\s+consulenza|studio\s+immobiliare|consulenza\s+immobiliare|consulente\s+immobiliare|mediazione\s+immobiliare|intermediazione\s+immobiliare|incarico\s+di\s+(?:vendita|mediazione)|trattativa\s+riservata\s+in\s+agenzia|nostra\s+esclusiva|proponiamo\s+in\s+vendita|per\s+info\s+e\s+visite\s+in\s+ufficio|provvigione|id(?:\s+(?:annuncio|crm|immobile|pratica))?\s*[:#]?\s*[a-z]*\d{3,}|cod(?:ice)?\.?\s*(?:annuncio|crm|agenzia|rif)\s*[:#]?\s*[a-z0-9\-]{2,}|rif\.?\s*(?:annuncio|crm|agenzia|immobile)?\s*[:#]?\s*[a-z0-9\-]{2,}|immobiliare\s+[a-z0-9]{2,}|gruppo\s+immobiliare|rete\s+immobiliare|tecnocasa|remax|re\/max|gabetti|tempocasa|frimm|toscano|engel|grimaldi|professionecasa|fondocasa|capitalhouse|kiron|affiliato)\b/i;

function classificaCategoriaClientSide(raw, currentCat, descClean) {
  const txtBase = `${raw.titolo || ''} ${descClean || ''}`.replace(REGEX_NON_AG_IMMOBILIARE_APP, ' ');
  const hasNoAgenzia = REGEX_NO_AGENZIA_APP.test(txtBase);
  REGEX_NO_AGENZIA_APP.lastIndex = 0;
  const txtSenzaNegazioni = txtBase.replace(REGEX_NO_AGENZIA_APP, ' ');
  const advLow = String(raw.nome_agenzia || raw.nome_inserzionista || '').toLowerCase();
  const matchAg = txtSenzaNegazioni.match(REGEX_CRM_O_AGENZIA_APP)
    || (advLow && advLow !== 'privato' ? advLow.match(/\b(?:agenzia|immobiliare|studio|srl|srls|remax|tecnocasa|gabetti|tempocasa|frimm)\b/i) : null);

  if (hasNoAgenzia && !matchAg && raw.is_privato !== false) {
    return { cat: 'privato', nomeAgenzia: 'Privato' };
  }
  if (matchAg) {
    return { cat: 'agenzia', nomeAgenzia: (raw.nome_agenzia && raw.nome_agenzia !== 'Privato') ? raw.nome_agenzia : `Agenzia (${matchAg[0].trim().slice(0, 24)})` };
  }
  return { cat: currentCat, nomeAgenzia: raw.nome_agenzia || (currentCat === 'privato' ? 'Privato' : 'Agenzia') };
}

export function estraiTelefonoDaTesto(testo) {
  if (!testo) return '';
  let cleaned = String(testo)
    .replace(/\(\d{7,}\)/g, ' ')
    .replace(/rif\.?\s*:?\s*\d+/gi, ' ')
    .replace(/€\s*[\d.,]+/g, ' ')
    .replace(/[\d.,]+\s*(?:€|euro|mq|m2|m²|metri\s*quadri)/gi, ' ');

  const mobileRe = /(?<!\d)((?:\+?39[\s.\-/]*|0039[\s.\-/]*)?3\d{2}(?:[\s.\-/]*\d){7,8})(?!\d)/g;
  let m;
  while ((m = mobileRe.exec(cleaned)) !== null) {
    const digits = normalizzaTelefonoChiave(m[1]);
    if (digits.startsWith('3') && digits.length >= 9 && digits.length <= 10) {
      return digits;
    }
  }

  const fixedRe = /(?<!\d)((?:\+?39[\s.\-/]*|0039[\s.\-/]*)?0\d{1,3}(?:[\s.\-/]*\d){5,8})(?!\d)/g;
  while ((m = fixedRe.exec(cleaned)) !== null) {
    const digits = normalizzaTelefonoChiave(m[1]);
    if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 11) {
      return digits;
    }
  }
  return '';
}

// ══════════════════════════════════════════════════════════════════════════════
// 📊 QUOTAZIONI IMMOBILIARI € / METRO QUADRO PER CITTÀ E ZONA (OMI / PORTALI)
// ══════════════════════════════════════════════════════════════════════════════
export const STORAGE_QUOTAZIONI_ZONA = 'GIANCANI_QUOTAZIONI_ZONA_V1';

export const DEFAULT_QUOTAZIONI_ZONA = [
  { id: 'san_leone', citta: 'San Leone (Agrigento)', prezzoMq: 1380, fonte: 'OMI / Portali 2025-26' },
  { id: 'sciacca', citta: 'Sciacca', prezzoMq: 1060, fonte: 'OMI / Portali 2025-26' },
  { id: 'villaggio_mose', citta: 'Villaggio Mosè (Agrigento)', prezzoMq: 1025, fonte: 'OMI / Portali 2025-26' },
  { id: 'realmonte', citta: 'Realmonte', prezzoMq: 870, fonte: 'OMI / Portali 2025-26' },
  { id: 'porto_empedocle', citta: 'Porto Empedocle', prezzoMq: 855, fonte: 'OMI / Portali 2025-26' },
  { id: 'agrigento', citta: 'Agrigento', prezzoMq: 835, fonte: 'OMI / Portali 2025-26' },
  { id: 'licata', citta: 'Licata', prezzoMq: 805, fonte: 'OMI / Portali 2025-26' },
  { id: 'siculiana', citta: 'Siculiana', prezzoMq: 780, fonte: 'OMI / Portali 2025-26' },
  { id: 'palma', citta: 'Palma di Montechiaro', prezzoMq: 750, fonte: 'OMI / Portali 2025-26' },
  { id: 'canicatti', citta: 'Canicattì', prezzoMq: 670, fonte: 'OMI / Portali 2025-26' },
  { id: 'ribera', citta: 'Ribera', prezzoMq: 640, fonte: 'OMI / Portali 2025-26' },
  { id: 'raffadali', citta: 'Raffadali', prezzoMq: 620, fonte: 'OMI / Portali 2025-26' },
  { id: 'favara', citta: 'Favara', prezzoMq: 470, fonte: 'OMI / Portali 2025-26' },
  { id: 'aragona', citta: 'Aragona', prezzoMq: 430, fonte: 'OMI / Portali 2025-26' },
  { id: 'comitini', citta: 'Comitini', prezzoMq: 340, fonte: 'OMI / Portali 2025-26' }
];

function normalizzaChiaveZona(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function caricaQuotazioniZona() {
  try {
    const raw = localStorage.getItem(STORAGE_QUOTAZIONI_ZONA);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length) {
        return arr.filter((r) => r && r.citta && Number(r.prezzoMq) > 0);
      }
    }
  } catch {}
  return DEFAULT_QUOTAZIONI_ZONA.map((x) => ({ ...x }));
}

export function salvaQuotazioniZona(list) {
  const clean = (Array.isArray(list) ? list : [])
    .map((r, i) => ({
      id: r.id || `zona_${i}_${Date.now()}`,
      citta: String(r.citta || '').trim(),
      prezzoMq: Math.round(Number(r.prezzoMq) || 0),
      fonte: String(r.fonte || 'Personalizzata').trim()
    }))
    .filter((r) => r.citta && r.prezzoMq > 0);
  try {
    localStorage.setItem(STORAGE_QUOTAZIONI_ZONA, JSON.stringify(clean));
  } catch {}
  return clean;
}

export function ripristinaQuotazioniZonaDefault() {
  const def = DEFAULT_QUOTAZIONI_ZONA.map((x) => ({ ...x }));
  salvaQuotazioniZona(def);
  return def;
}

export function trovaQuotazioneZona(comune = '', zonaOrTitolo = '') {
  const list = caricaQuotazioniZona();
  const hay = normalizzaChiaveZona(`${comune} ${zonaOrTitolo}`);
  const comKey = normalizzaChiaveZona(comune);

  // Controlla prima micro-zone specifiche (San Leone, Villaggio Mose, ecc.)
  const ordered = [...list].sort((a, b) => b.citta.length - a.citta.length);
  for (const row of ordered) {
    const baseName = normalizzaChiaveZona(row.citta.replace(/\([^)]*\)/g, ''));
    if (baseName.length >= 4 && hay.includes(baseName)) {
      return row;
    }
  }
  for (const row of ordered) {
    const baseName = normalizzaChiaveZona(row.citta.replace(/\([^)]*\)/g, ''));
    if (comKey && baseName && (comKey.includes(baseName) || baseName.includes(comKey))) {
      return row;
    }
  }
  return list.find((r) => normalizzaChiaveZona(r.citta) === 'favara') || list[0] || null;
}

export function estraiPrezzoNumerico(raw) {
  if (typeof raw === 'number') return raw >= 5000 ? raw : 0;
  const s = String(raw || '').trim();
  if (!s || /su richiesta|trattativa|riservata/i.test(s)) return 0;
  const milaMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:mila|k)\b/i);
  if (milaMatch) {
    const v = parseFloat(milaMatch[1].replace(',', '.')) * 1000;
    return v >= 5000 ? Math.round(v) : 0;
  }
  const m = s.match(/(\d{1,3}(?:[.\s]\d{3})+|\d{5,8})(?:,\d{1,2})?/);
  if (!m) return 0;
  const n = parseInt(m[1].replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) && n >= 5000 && n <= 50000000 ? n : 0;
}

export function estraiMetriQuadriItem(item) {
  if (!item) return 0;
  const direct = parseMqNumerico(item.superficie || item.metriQuadri || '');
  if (direct >= 12 && direct <= 50000) return direct;
  const txt = `${item.titolo || ''} ${item.via_zona || ''} ${item.descrizione || ''}`;
  const m = txt.match(/(\d+(?:[.,]\d+)?)\s*(?:metri\s*quadri|mq\.?|m²|m2)\b/i);
  if (m) {
    const n = Math.round(parseFloat(m[1].replace(',', '.')));
    if (n >= 12 && n <= 50000) return n;
  }
  return 0;
}

export function valutaPrezzoMetroQuadro(item) {
  const prezzoNum = estraiPrezzoNumerico(item?.prezzo);
  const mqNum = estraiMetriQuadriItem(item);
  if (!prezzoNum || !mqNum) return null;

  const prezzoMq = Math.round(prezzoNum / mqNum);
  const rifRow = trovaQuotazioneZona(item?.comune || '', `${item?.via_zona || ''} ${item?.titolo || ''}`);
  const rifMq = Number(rifRow?.prezzoMq || 0);
  const zonaNome = rifRow?.citta || item?.comune || 'Zona';

  if (!rifMq) {
    return {
      prezzoNum,
      mqNum,
      prezzoMq,
      rifMq: 0,
      zonaNome,
      diffPct: 0,
      status: 'conforme',
      labelStato: 'Media Zona N/D',
      summary: `📊 ${prezzoMq.toLocaleString('it-IT')} € / metro quadro (${mqNum} metri quadri)`
    };
  }

  const diffPct = Math.round(((prezzoMq - rifMq) / rifMq) * 100);
  let status = 'conforme';
  let labelStato = 'Prezzo Conforme';
  if (diffPct <= -12) {
    status = 'basso';
    labelStato = 'Prezzo Molto Basso';
  } else if (diffPct >= 12) {
    status = 'alto';
    labelStato = 'Prezzo Troppo Alto';
  }

  const sign = diffPct > 0 ? '+' : '';
  const icon = status === 'basso' ? '💚' : (status === 'alto' ? '🔴' : '🟠');
  const summary = `${icon} ${labelStato} (${sign}${diffPct}%): ${prezzoMq.toLocaleString('it-IT')} € / metro quadro • Media ${zonaNome}: ${rifMq.toLocaleString('it-IT')} € / metro quadro`;

  return { prezzoNum, mqNum, prezzoMq, rifMq, zonaNome, diffPct, status, labelStato, summary };
}

export function renderBadgeValutazioneMqHtml(item) {
  const ev = valutaPrezzoMetroQuadro(item);
  if (!ev) return '';
  const cls = ev.status === 'basso' ? 'is-low' : (ev.status === 'alto' ? 'is-high' : 'is-fair');
  const esc = (v) => String(v || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<div class="mq-eval-badge ${cls}">${esc(ev.summary)}</div>`;
}

export function normalizzaTelefonoChiave(tel) {
  let digits = String(tel || '').replace(/\D/g, '');
  if (digits.startsWith('0039') && digits.length > 12) {
    digits = digits.slice(4);
  } else if (digits.startsWith('39') && digits.length > 10) {
    digits = digits.slice(2);
  }
  return digits;
}

export function caricaMemoria30Giorni(memCloud = {}) {
  const mem = { ...(memCloud || {}) };
  try {
    const raw = localStorage.getItem('GIANCANI_MEMORIA_30GG');
    if (raw) Object.assign(mem, JSON.parse(raw));
  } catch {}

  let cambiato = false;
  // Migra eventuali vecchi "visti permanenti" nella coda a scadenza 15 giorni
  try {
    const oldVistiRaw = localStorage.getItem('GIANCANI_IMMOBILI_VISTI');
    if (oldVistiRaw) {
      const oldIds = JSON.parse(oldVistiRaw);
      if (Array.isArray(oldIds) && oldIds.length) {
        const now = new Date();
        oldIds.forEach((oid) => {
          if (oid && !mem[oid]) {
            mem[oid] = {
              id: oid,
              canale: 'VISTO',
              data_invio: `${now.toLocaleDateString('it-IT')} ${now.toLocaleTimeString('it-IT').slice(0, 5)}`,
              timestamp_ms: now.getTime(),
              giorni_rimanenti: GIORNI_SCADENZA_MEMORIA
            };
          }
        });
        cambiato = true;
      }
      localStorage.removeItem('GIANCANI_IMMOBILI_VISTI');
    }
  } catch {}

  const nowMs = Date.now();
  const attiva = {};
  for (const k of Object.keys(mem)) {
    const rec = mem[k];
    const ts = Number(rec?.timestamp_ms || 0);
    if (ts) {
      const ggPassati = Math.floor((nowMs - ts) / (24 * 60 * 60 * 1000));
      if (nowMs - ts < MS_30_GIORNI) {
        rec.scaduto_15gg = false;
        rec.giorni_rimanenti = Math.max(1, GIORNI_SCADENZA_MEMORIA - ggPassati);
        attiva[k] = rec;
      } else {
        rec.scaduto_15gg = true;
        rec.giorni_passati = ggPassati;
        attiva[k] = rec;
      }
    } else {
      cambiato = true;
    }
  }
  if (cambiato) {
    try { localStorage.setItem('GIANCANI_MEMORIA_30GG', JSON.stringify(attiva)); } catch {}
  }
  return attiva;
}

export function getStatoMemoriaItem(item, mem) {
  if (!item || !mem) return null;
  const telRaw = String(item.telefono || '').replace(/\D/g, '');
  const telClean = normalizzaTelefonoChiave(telRaw);
  const emClean = String(item.email_contatto || '').toLowerCase().trim();
  const rec = mem[item.id]
    || (telClean.length >= 8 ? mem['TEL_' + telClean] : null)
    || (telRaw.length >= 8 ? mem['TEL_' + telRaw] : null)
    || (emClean ? mem['EMAIL_' + emClean] : null)
    || null;
  return (rec && !rec.scaduto_15gg) ? rec : null;
}

export function getStatoScaduto15gg(item, mem) {
  if (!item || !mem) return null;
  const telRaw = String(item.telefono || '').replace(/\D/g, '');
  const telClean = normalizzaTelefonoChiave(telRaw);
  const emClean = String(item.email_contatto || '').toLowerCase().trim();
  const rec = mem[item.id]
    || (telClean.length >= 8 ? mem['TEL_' + telClean] : null)
    || (telRaw.length >= 8 ? mem['TEL_' + telRaw] : null)
    || (emClean ? mem['EMAIL_' + emClean] : null)
    || null;
  return (rec && rec.scaduto_15gg) ? rec : null;
}

export function registraInvioInMemoria30Giorni(item, canale = 'CONTATTO_DIRETTO', memCloud = {}) {
  const mem = caricaMemoria30Giorni(memCloud);
  const now = new Date();
  const dateStr = `${now.toLocaleDateString('it-IT')} ${now.toLocaleTimeString('it-IT').slice(0, 5)}`;
  const telRaw = String(item.telefono || '').replace(/\D/g, '');
  const telClean = normalizzaTelefonoChiave(telRaw);
  const emClean = String(item.email_contatto || '').toLowerCase().trim();

  const rec = {
    id: item.id,
    telefono: telClean,
    email_contatto: emClean,
    nome: item.nome_privato || 'Proprietario Privato',
    comune: item.comune || 'Agrigento',
    canale,
    data_invio: dateStr,
    timestamp_ms: now.getTime(),
    giorni_rimanenti: GIORNI_SCADENZA_MEMORIA
  };

  mem[item.id] = rec;
  if (telClean.length >= 8) mem['TEL_' + telClean] = rec;
  if (emClean) mem['EMAIL_' + emClean] = rec;

  try {
    localStorage.setItem('GIANCANI_MEMORIA_30GG', JSON.stringify(mem));
  } catch {}

  try {
    fetch(WEBHOOK_CACCIATORI, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'registra_invio_presentazione', ...rec })
    }).catch(() => {});
    fetch(CACCIATORI_AGENZIE_CLOUD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'registra_contatto_cacciatori', ...rec }),
      keepalive: true
    }).catch(() => {});
  } catch {}

  return rec;
}

export function sbloccaContattoMemoria(itemId, telefono = '', email = '', memCloud = {}) {
  const mem = caricaMemoria30Giorni(memCloud);
  delete mem[itemId];
  const telRaw = String(telefono || '').replace(/\D/g, '');
  const telClean = normalizzaTelefonoChiave(telRaw);
  const emClean = String(email || '').toLowerCase().trim();
  if (telClean) delete mem['TEL_' + telClean];
  if (telRaw) delete mem['TEL_' + telRaw];
  if (emClean) delete mem['EMAIL_' + emClean];
  if (memCloud) {
    delete memCloud[itemId];
    if (telClean) delete memCloud['TEL_' + telClean];
    if (telRaw) delete memCloud['TEL_' + telRaw];
    if (emClean) delete memCloud['EMAIL_' + emClean];
  }
  try {
    localStorage.setItem('GIANCANI_MEMORIA_30GG', JSON.stringify(mem));
  } catch {}
}

export async function sincronizzaMemoriaCloud() {
  const r = await fetch(`${WEBHOOK_CACCIATORI}?action=get_memoria_contatti`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const data = await r.json();
  if (data && data.memoria) {
    const localMem = caricaMemoria30Giorni({});
    Object.assign(localMem, data.memoria);
    localStorage.setItem('GIANCANI_MEMORIA_30GG', JSON.stringify(localMem));
    return localMem;
  }
  return caricaMemoria30Giorni({});
}

export function caricaVisti() {
  // I visti sono ora gestiti con scadenza automatica 15 giorni dentro GIANCANI_MEMORIA_30GG
  return [];
}

export function segnaComeVistoStorage(itemOrId, canale = 'VISTO', memCloud = {}) {
  const item = (itemOrId && typeof itemOrId === 'object') ? itemOrId : { id: String(itemOrId || '') };
  if (!item.id) return;
  return registraInvioInMemoria30Giorni(item, canale || 'VISTO', memCloud);
}

export function rimuoviDaVistiStorage(itemId, telefono = '', email = '', memCloud = {}) {
  sbloccaContattoMemoria(itemId, telefono, email, memCloud);
}

export function salvaNumeroManualeVenditore(itemId, telefonoRaw, dataset = []) {
  const clean = String(telefonoRaw || '').trim();
  const digits = clean.replace(/\D/g, '');
  if (!itemId || digits.length < 8) return '';
  let map = {};
  try { map = JSON.parse(localStorage.getItem('GIANCANI_NUMERI_AGGIUNTI_MANUALI') || '{}'); } catch {}
  map[itemId] = clean;
  try { localStorage.setItem('GIANCANI_NUMERI_AGGIUNTI_MANUALI', JSON.stringify(map)); } catch {}
  dataset.forEach((it) => {
    if (it.id === itemId) it.telefono = clean;
  });
  return clean;
}

export function applicaPromossiESegnalazioni(dataset, cloudAgenzie = null) {
  let promossi = [];
  let segnalateId = [];
  let segnalateTel = ['3284670316'];
  let numeriManuali = {};
  try {
    promossi = JSON.parse(localStorage.getItem('GIANCANI_PROMOSSI_PRIVATI') || '[]');
    segnalateId = JSON.parse(localStorage.getItem('GIANCANI_AGENZIE_SEGNALATE_ID') || '[]');
    const extraTel = JSON.parse(localStorage.getItem('GIANCANI_AGENZIE_SEGNALATE_TEL') || '[]');
    segnalateTel = Array.from(new Set(segnalateTel.concat(extraTel)));
    numeriManuali = JSON.parse(localStorage.getItem('GIANCANI_NUMERI_AGGIUNTI_MANUALI') || '{}');
  } catch {}

  if (cloudAgenzie && typeof cloudAgenzie === 'object') {
    const cIds = Array.isArray(cloudAgenzie.ids) ? cloudAgenzie.ids.map(String) : [];
    const cTels = Array.isArray(cloudAgenzie.tels) ? cloudAgenzie.tels.map((t) => normalizzaTelefonoChiave(t)).filter((t) => t.length >= 8) : [];
    segnalateId = Array.from(new Set(segnalateId.concat(cIds)));
    segnalateTel = Array.from(new Set(segnalateTel.concat(cTels)));
    try {
      localStorage.setItem('GIANCANI_AGENZIE_SEGNALATE_ID', JSON.stringify(segnalateId));
      localStorage.setItem('GIANCANI_AGENZIE_SEGNALATE_TEL', JSON.stringify(segnalateTel));
    } catch {}
  }

  dataset.forEach((it) => {
    if (numeriManuali[it.id]) it.telefono = numeriManuali[it.id];
    if (promossi.includes(it.id)) it.cat = 'privato';
    const telClean = normalizzaTelefonoChiave(it.telefono || '');
    if (segnalateId.includes(it.id) || (telClean.length >= 8 && segnalateTel.includes(telClean))) {
      it.cat = 'agenzia';
      if (!it.nome_agenzia || it.nome_agenzia === 'Privato') {
        it.nome_agenzia = telClean ? `Agenzia (${telClean})` : 'Agenzia Segnalata';
      }
    }
  });
}

export function promuoviSospettoAVeroPrivatoStorage(itemId, dataset) {
  let promossi = [];
  try { promossi = JSON.parse(localStorage.getItem('GIANCANI_PROMOSSI_PRIVATI') || '[]'); } catch {}
  if (!promossi.includes(itemId)) promossi.push(itemId);
  try { localStorage.setItem('GIANCANI_PROMOSSI_PRIVATI', JSON.stringify(promossi)); } catch {}
  dataset.forEach((it) => { if (it.id === itemId) it.cat = 'privato'; });
}

export function segnaComeAgenziaStorage(itemId, telefono, dataset) {
  let segnalateId = [];
  let segnalateTel = [];
  try {
    segnalateId = JSON.parse(localStorage.getItem('GIANCANI_AGENZIE_SEGNALATE_ID') || '[]');
    segnalateTel = JSON.parse(localStorage.getItem('GIANCANI_AGENZIE_SEGNALATE_TEL') || '[]');
  } catch {}
  if (!segnalateId.includes(itemId)) segnalateId.push(itemId);
  const telClean = normalizzaTelefonoChiave(telefono || '');
  if (telClean.length >= 8 && !segnalateTel.includes(telClean)) segnalateTel.push(telClean);
  try {
    localStorage.setItem('GIANCANI_AGENZIE_SEGNALATE_ID', JSON.stringify(segnalateId));
    localStorage.setItem('GIANCANI_AGENZIE_SEGNALATE_TEL', JSON.stringify(segnalateTel));
  } catch {}
  applicaPromossiESegnalazioni(dataset);

  // Salvataggio persistente sullo Sheet Google (AGENZIE_SEGNALATE) così non riappare agli aggiornamenti
  try {
    fetch(CACCIATORI_AGENZIE_CLOUD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'segnala_agenzia_cacciatori', id: itemId, telefono: telClean }),
      keepalive: true
    }).catch(() => {});
  } catch {}
}

export function getIndiceOrdineComune(comune) {
  const cLow = String(comune || '').toLowerCase();
  for (let i = 0; i < ORDINE_COMUNI_TARGET.length; i++) {
    if (cLow.includes(ORDINE_COMUNI_TARGET[i].toLowerCase())) return i;
  }
  return 99;
}

export function getSalutoOrario() {
  const ora = new Date().getHours();
  if (ora < 13) return 'Buongiorno';
  if (ora < 18) return 'Buon pomeriggio';
  return 'Buonasera';
}

function estraiFraseFonteAnnuncio(item = {}) {
  const rawFonte = String(item.fonte || '').trim();
  const rawUrl = String(item.url || item.link || '').trim();
  let url = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
  let dominio = '';
  if (url) {
    try {
      dominio = new URL(url).hostname.replace(/^www\./i, '');
    } catch {}
  }
  const fonte = (rawFonte && !/^privato|manuale|custom$/i.test(rawFonte)) ? rawFonte : dominio;
  if (fonte && url) return `su *${fonte}* (${url})`;
  if (fonte) return `su *${fonte}*`;
  if (url) return `a questo link: ${url}`;
  return 'online';
}

export function costruisciRiepilogoImmobile(item = {}) {
  const cleanStr = (v) => String(v || '').replace(/\s+/g, ' ').trim();
  const titolo = cleanStr(item.titolo);
  const tipologia = cleanStr(item.tipologia);
  const comune = cleanStr(item.comune);
  const viaZona = cleanStr(item.via_zona);
  const prezzo = cleanStr(item.prezzo);
  const mqRaw = cleanStr(item.superficie);
  const mq = (mqRaw && !/non\s+specificat/i.test(mqRaw)) ? safeMq(mqRaw) : '';

  // Riga principale (serve anche come appunto rapido per l'agente)
  const parts = [];
  const intestazione = (tipologia && !/immobile$/i.test(tipologia))
    ? tipologia
    : (titolo ? titolo.slice(0, 55) : 'Immobile in vendita');
  let loc = intestazione;
  if (comune && !loc.toLowerCase().includes(comune.toLowerCase())) {
    loc += ` a ${comune}`;
  }
  if (viaZona && !loc.toLowerCase().includes(viaZona.toLowerCase())) {
    loc += ` (${viaZona.slice(0, 38)})`;
  }
  parts.push(loc);
  if (mq) parts.push(mq);
  if (prezzo && !/su\s+richiesta/i.test(prezzo)) parts.push(prezzo);

  const lines = [`🏡 *${parts.join(' — ')}*`];

  // Se c'è una descrizione ben scritta, estrai un riassunto sintetico e dettagli chiave
  let desc = cleanStr(item.descrizione);
  if (typeof pulisciDescrizioneAnnuncioInApp === 'function' && desc) {
    try { desc = cleanStr(pulisciDescrizioneAnnuncioInApp(desc)); } catch {}
  }
  desc = desc
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/(?:\+?39[\s.-]?)?3\d{2}[\s.-]?\d{3}[\s.-]?\d{3,4}/g, '')
    .replace(/\b(no\s+agenzie|no\s+perditempo|astenersi\s+agenzie|chiamare\s+ore\s+pasti|solo\s+contatto\s+telefonico)\b[^.!?]*[.!?]*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s,.;:]+$/g, '')
    .trim();

  if (desc.length >= 35) {
    // Rileva caratteristiche concrete presenti nell'annuncio
    const tags = [];
    const checks = [
      [/\b(\d+)\s*(?:°|º)?\s*piano\b/i, (m) => `${m[1]}° piano`],
      [/\bpiano\s+terra\b/i, 'piano terra'],
      [/\bascensor[ei]\b/i, 'ascensore'],
      [/\b(garage|box\s+auto|posto\s+auto)\b/i, (m) => m[1].toLowerCase()],
      [/\b(terrazz[oa]|veranda)\b/i, (m) => m[1].toLowerCase()],
      [/\bgiardino\b/i, 'giardino'],
      [/\bvista\s+(mare|panoramica)\b/i, (m) => `vista ${m[1].toLowerCase()}`],
      [/\b(\d+)\s*(?:camere|vani|locali)\b/i, (m) => `${m[1]} vani/camere`],
      [/\b(\d+)\s*bagn[oi]\b/i, (m) => `${m[1]} bagni`],
      [/\bristrutturat[oa]\b/i, 'ristrutturato'],
      [/\b(da\s+ristrutturare|grezzo)\b/i, (m) => m[1].toLowerCase()],
      [/\b(nuova\s+costruzione|recente\s+costruzione)\b/i, 'recente costruzione'],
    ];
    for (const [rx, label] of checks) {
      const m = desc.match(rx);
      if (m) {
        const val = typeof label === 'function' ? label(m) : label;
        if (!tags.includes(val)) tags.push(val);
      }
      if (tags.length >= 5) break;
    }

    // Taglia un estratto naturale fino a ~165 caratteri senza spezzare parole
    let estratto = desc;
    if (estratto.length > 165) {
      const cut = estratto.slice(0, 165);
      const lastPunct = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '), cut.lastIndexOf(', '));
      estratto = (lastPunct > 75 ? cut.slice(0, lastPunct) : cut.slice(0, cut.lastIndexOf(' '))).trim() + '…';
    }
    if (tags.length >= 2) {
      lines.push(`✨ Caratteristiche lette: ${tags.join(', ')}`);
    }
    lines.push(`📝 Dettagli: "${estratto}"`);
  }

  return lines.join('\n');
}

export function compilaMessaggioPresentazione(item) {
  let ytUrl = DEFAULT_YT_PRESENTAZIONE;
  let tpl = DEFAULT_TEMPLATE_PRESENTAZIONE_WA;
  try {
    ytUrl = localStorage.getItem('GIANCANI_YT_URL') || DEFAULT_YT_PRESENTAZIONE;
    tpl = localStorage.getItem('GIANCANI_MSG_PRESENTAZIONE_V6') || DEFAULT_TEMPLATE_PRESENTAZIONE_WA;
  } catch {}
  const nomeRaw = String(item.nome_privato || '').trim();
  const hasNome = nomeRaw && !/proprietario\s+privato|sconosciuto|privato/i.test(nomeRaw);
  const nome = hasNome ? nomeRaw : 'proprietario';
  const nomeSaluto = hasNome ? `Sig./Sig.ra ${nomeRaw}` : 'gentile proprietario';
  const salutoOrario = getSalutoOrario();
  const riepilogo = costruisciRiepilogoImmobile(item);
  const fraseFonte = estraiFraseFonteAnnuncio(item);

  let msg = tpl
    .replace(/\{\{SALUTO_ORARIO\}\}/g, salutoOrario)
    .replace(/\bbuongiorno\b/i, salutoOrario)
    .replace(/\{\{NOME_SALUTO\}\}/g, nomeSaluto)
    .replace(/\{\{NOME\}\}/g, nome)
    .replace(/\{\{FRASE_FONTE\}\}/g, fraseFonte)
    .replace(/\{\{FONTE_ANNUNCIO\}\}/g, String(item.fonte || '').trim())
    .replace(/\{\{LINK_ANNUNCIO\}\}/g, String(item.url || item.link || '').trim())
    .replace(/\{\{RIEPILOGO_IMMOBILE\}\}/g, riepilogo)
    .replace(/\{\{COMUNE\}\}/g, item.comune || 'Agrigento')
    .replace(/\{\{VIA_ZONA\}\}/g, item.via_zona || item.titolo || '')
    .replace(/\{\{METRI_QUADRI\}\}/g, safeMq(item.superficie) || 'Non specificata')
    .replace(/\{\{PREZZO\}\}/g, item.prezzo || 'Su richiesta')
    .replace(/\{\{LINK_YOUTUBE\}\}/g, ytUrl);

  // Garantisce che il riepilogo immobile sia sempre presente anche se un template custom lo omette
  if (!tpl.includes('{{RIEPILOGO_IMMOBILE}}') && riepilogo) {
    msg = msg.replace(/\n*(— Immobiliare Giancani\s*)?$/i, `\n\n${riepilogo}\n\n— Immobiliare Giancani`);
  }

  msg = safeMq(msg);
  if (!msg.includes('— Immobiliare Giancani')) {
    msg = msg.replace(/\s*Immobiliare Giancani\s*$/i, '').trim() + '\n— Immobiliare Giancani';
  }
  return msg;
}

export const CACCIATORI_SHEET_ID = '1YJkAPMHQYIsRSGwy0aZfhXx2hPOL1GaSSdt2gTHyY60';
export const CACCIATORI_SHEET_WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbyN-G1ZaFCSqTqJGPBosK1VWachl-dW-MT-k_lbJ5lSeME8Ado2TLnRtYWF3nQNGUz-/exec';
export const CACCIATORI_AGENZIE_CLOUD_URL = 'https://script.google.com/macros/s/AKfycbwEeH82YCSoOc-KRZx6pSQa_k3Kb5i252_Ajljlo20IOBinGiqA1E0ZE_2gKljHpLu3/exec';
export const CACCIATORI_LIVE_DB_URL = 'https://giancaniimmobiliare2-droid.github.io/cacciatori-immobili-live/cacciatore_db.json';

function normalizzaItemCacciatoreLive(raw, keyId = '', aiEntry = null) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || keyId || '').trim();
  if (!id) return null;
  const catRaw = String(raw.categoria_classificazione || raw.cat || '').toLowerCase();
  const aiStato = String(raw.ai_stato || aiEntry?.stato_ai || '').toLowerCase();
  const aiMotivo = String(raw.ai_motivo || aiEntry?.motivo_ai || '').trim();
  const aiNome = String(raw.ai_nome_contatto || aiEntry?.nome_contatto || '').trim();
  let cat = 'privato';
  if (catRaw === 'agenzia' || raw.is_privato === false || aiStato === 'agenzia') cat = 'agenzia';
  else if (catRaw === 'sospetto_agenzia' || raw.is_sospetto_agenzia) cat = 'sospetto_agenzia';
  else if (catRaw === 'privato' || raw.is_privato) cat = 'privato';

  const desc = pulisciDescrizioneAnnuncioInApp(raw.descrizione || raw.titolo || '');
  const clsFix = classificaCategoriaClientSide(raw, cat, desc);
  cat = clsFix.cat;
  let telFinal = String(raw.telefono || aiEntry?.telefono || '').trim();
  if (normalizzaTelefonoChiave(telFinal).length < 8) {
    const extracted = estraiTelefonoDaTesto(`${raw.descrizione || ''} ${raw.titolo || ''}`);
    if (extracted) telFinal = extracted;
  }
  const nomeRaw = String(raw.nome_privato || raw.nome_inserzionista || '').trim();
  const nomeFinal = (nomeRaw && nomeRaw !== 'Proprietario Privato') ? nomeRaw : (aiNome && aiNome !== 'Proprietario' ? aiNome : 'Proprietario Privato');
  const agName = (aiStato === 'agenzia' && (!clsFix.nomeAgenzia || clsFix.nomeAgenzia === 'Privato' || clsFix.nomeAgenzia === 'Agenzia'))
    ? (aiMotivo || 'Agenzia (IA)')
    : clsFix.nomeAgenzia;
  return {
    id,
    cat,
    fonte: raw.fonte || 'Subito.it',
    comune: raw.comune || 'Agrigento',
    titolo: raw.titolo || 'Immobile in vendita',
    via_zona: raw.via_zona || raw.titolo || raw.comune || '',
    tipologia: raw.tipologia || 'Appartamento / Immobile',
    superficie: safeMq(raw.superficie || ''),
    prezzo: raw.prezzo || 'Su richiesta',
    prezzo_iniziale: raw.prezzo_iniziale || raw.prezzo || 'Su richiesta',
    ribasso_importo: Number(raw.ribasso_importo || 0),
    ribasso_percentuale: Number(raw.ribasso_percentuale || 0),
    ha_ribasso: Boolean(raw.ha_ribasso),
    nome_privato: nomeFinal,
    nome_agenzia: agName,
    telefono: telFinal,
    email_contatto: String(raw.email_contatto || (String(raw.email || '').includes('@') ? raw.email : '') || '').trim(),
    motivo_sospetto: raw.motivo_sospetto || '',
    url: raw.url || '',
    foto_url: raw.foto_url || '',
    descrizione: desc,
    timestamp: String(raw.ultimo_rilevamento || raw.timestamp || '').replace('T', ' ').slice(0, 16)
  };
}

export async function loadCacciatoriDataset() {
  let base = { dataset: [], memoria_invii_30gg: {}, ultimo_aggiornamento: '', fonte_attiva: '' };

  // 1. Tenta prima la lettura diretta dal Google Sheet dedicato Cacciatori (via Web App collegata)
  let liveRaw = null;
  try {
    const sheetUrl = `${CACCIATORI_SHEET_WEBAPP_URL}?action=get_cacciatori_da_sheet&ts=${Date.now()}`;
    const resSheet = await fetch(sheetUrl, { cache: 'no-store' });
    if (resSheet.ok) {
      const txtSheet = await resSheet.text();
      if (txtSheet && txtSheet.trim().startsWith('{')) {
        const parsedSheet = JSON.parse(txtSheet);
        if (parsedSheet && parsedSheet.immobili && Object.keys(parsedSheet.immobili).length > 0) {
          liveRaw = parsedSheet;
          base.fonte_attiva = 'google_sheet';
        }
      }
    }
  } catch {}

  // 2. Fallback sul feed live GitHub Pages se la Web App dello Sheet non è ancora autorizzata o offline
  if (!liveRaw) {
    try {
      const liveUrl = `${CACCIATORI_LIVE_DB_URL}?ts=${Date.now()}`;
      const resLive = await fetch(liveUrl, { cache: 'no-store' });
      if (resLive.ok) {
        liveRaw = await resLive.json();
        base.fonte_attiva = 'github_live_json';
      }
    } catch {}
  }

  if (liveRaw && liveRaw.immobili && typeof liveRaw.immobili === 'object') {
    // Unisce eventuali alert email di Immobiliare.it se non già presenti nel dataset
    try {
      const alertUrl = `${CACCIATORI_SHEET_WEBAPP_URL}?action=get_alert_immobiliare&ts=${Date.now()}`;
      const resAlert = await fetch(alertUrl, { cache: 'no-store' });
      if (resAlert.ok) {
        const txtAlert = await resAlert.text();
        if (txtAlert && txtAlert.trim().startsWith('{')) {
          const parsedAlert = JSON.parse(txtAlert);
          if (parsedAlert && Array.isArray(parsedAlert.items)) {
            parsedAlert.items.forEach((it) => {
              if (it && it.id && !liveRaw.immobili[it.id]) {
                liveRaw.immobili[it.id] = it;
              }
            });
          }
        }
      }
    } catch {}
    const aiCacheMap = (liveRaw.ai_contatto_cache && typeof liveRaw.ai_contatto_cache === 'object') ? liveRaw.ai_contatto_cache : {};
    const mapped = Object.entries(liveRaw.immobili)
      .map(([k, v]) => normalizzaItemCacciatoreLive(v, k, aiCacheMap[k] || null))
      .filter(Boolean)
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
    base = {
      dataset: mapped,
      memoria_invii_30gg: liveRaw.memoria_invii_30gg || {},
      ultimo_aggiornamento: liveRaw.ultimo_aggiornamento || '',
      fonte_attiva: base.fonte_attiva || 'google_sheet'
    };
    try {
      localStorage.setItem('GIANCANI_CACCIATORI_LIVE_CACHE', JSON.stringify(base));
    } catch {}
  } else {
    // 2. Cache locale dell'ultimo scaricamento live
    try {
      const cached = JSON.parse(localStorage.getItem('GIANCANI_CACCIATORI_LIVE_CACHE') || 'null');
      if (cached && Array.isArray(cached.dataset) && cached.dataset.length) base = cached;
    } catch {}
    // 3. Fallback sul JSON incluso nell'APK
    if (!base.dataset.length) {
      try {
        const res = await fetch('./data/cacciatori_dataset.json');
        if (res.ok) {
          const rawPkg = await res.json();
          if (rawPkg && Array.isArray(rawPkg.dataset)) {
            rawPkg.dataset = rawPkg.dataset.map((x) => normalizzaItemCacciatoreLive(x, x.id)).filter(Boolean);
          }
          base = rawPkg || base;
        }
      } catch {}
    }
  }

  let custom = [];
  try {
    custom = JSON.parse(localStorage.getItem('GIANCANI_VENDITORI_CUSTOM') || '[]');
  } catch {}
  let cloudAg = liveRaw?.agenzie_segnalate || null;
  try {
    const rAg = await fetch(`${CACCIATORI_AGENZIE_CLOUD_URL}?action=get_agenzie_segnalate_cacciatori&ts=${Date.now()}`, { cache: 'no-store' });
    if (rAg.ok) {
      const jAg = await rAg.json();
      if (jAg && jAg.ok) {
        if (!cloudAg) cloudAg = { ids: jAg.ids || [], tels: jAg.tels || [] };
        if (jAg.memoria && typeof jAg.memoria === 'object') {
          base.memoria_invii_30gg = { ...(base.memoria_invii_30gg || {}), ...jAg.memoria };
        }
      }
    }
  } catch {}
  const list = [...custom, ...(Array.isArray(base.dataset) ? base.dataset : [])];
  applicaPromossiESegnalazioni(list, cloudAg);
  return {
    dataset: list,
    memoriaCloud: base.memoria_invii_30gg || {},
    ultimoAggiornamento: base.ultimo_aggiornamento || ''
  };
}

export function aggiungiVenditoreCustom(form) {
  const newItem = {
    id: `MAN-${Date.now()}`,
    cat: 'privato',
    fonte: 'Inserimento Manuale App',
    comune: (form.comune || 'Favara').trim(),
    titolo: (form.titolo || `${form.tipologia || 'Immobile'} a ${form.comune || 'Favara'}`).trim(),
    via_zona: (form.via_zona || form.comune || 'Favara').trim(),
    tipologia: (form.tipologia || 'Appartamento').trim(),
    superficie: safeMq(form.superficie || '120') + (String(form.superficie || '').toLowerCase().includes('metri quadri') ? '' : ' metri quadri'),
    prezzo: form.prezzo ? (String(form.prezzo).includes('€') ? String(form.prezzo) : `${form.prezzo} €`) : 'Su richiesta',
    nome_privato: (form.nome || 'Proprietario Privato').trim(),
    nome_agenzia: 'Privato',
    telefono: (form.telefono || '').trim(),
    email_contatto: (form.email || '').trim(),
    url: form.url || 'https://www.immobiliaregiancani.it',
    foto_url: form.foto_url || 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=500&auto=format&fit=crop&q=60',
    descrizione: `${safeMq(form.descrizione || `${form.tipologia || 'Immobile'} in vendita a ${form.comune || 'Favara'}.`)}\n— Immobiliare Giancani`,
    timestamp: new Date().toISOString().slice(0, 16).replace('T', ' ')
  };
  let custom = [];
  try { custom = JSON.parse(localStorage.getItem('GIANCANI_VENDITORI_CUSTOM') || '[]'); } catch {}
  custom.unshift(newItem);
  try { localStorage.setItem('GIANCANI_VENDITORI_CUSTOM', JSON.stringify(custom)); } catch {}
  return newItem;
}

// ══════════════════════════════════════════════════════════════════════════════
// 🤝 SEZIONE 2: CRM ACQUIRENTI & MOTORE DI INCROCIO INTELLIGENTE (SMART MATCH)
// ══════════════════════════════════════════════════════════════════════════════

export function caricaAcquirentiCRM() {
  try {
    const raw = localStorage.getItem('GIANCANI_ACQUIRENTI_CRM');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch {}
  try {
    localStorage.setItem('GIANCANI_ACQUIRENTI_CRM', JSON.stringify(SEED_ACQUIRENTI));
  } catch {}
  return [...SEED_ACQUIRENTI];
}

export function salvaAcquirentiCRM(list) {
  try { localStorage.setItem('GIANCANI_ACQUIRENTI_CRM', JSON.stringify(list || [])); } catch {}
}

export function parseNumeroPulito(str) {
  if (typeof str === 'number') return str;
  const cleaned = String(str || '').replace(/[^\d]/g, '');
  const n = parseInt(cleaned, 10);
  return Number.isFinite(n) ? n : 0;
}

export function parseMqNumerico(str) {
  const m = String(str || '').match(/(\d+(?:[.,]\d+)?)/);
  return m ? Math.round(parseFloat(m[1].replace(',', '.'))) : 0;
}

/**
 * 🎯 Calcola gli immobili compatibili per un Acquirente incrociando:
 * 1) Inserzioni Agenzia (Fogli Sheet / Archivio Colonna F)
 * 2) Venditori Privati Verificati (Cacciatori di Immobili)
 */
export function calcolaIncrociPerAcquirente(acq, { cacciatori = [], sheetImmobili = [], archivio = [] } = {}) {
  const cCom = String(acq.comune || '').trim().toLowerCase();
  const cTip = String(acq.tipologia || '').trim().toLowerCase();
  const cBud = Number(acq.budgetMax || 0);
  const cMq = Number(acq.mqMin || 0);

  const kandidati = [];

  // A. Da Fogli Google Sheet attivi in Agenzia
  (sheetImmobili || []).forEach((s) => {
    const label = s.nome || s.label || s.tabName || 'Immobile Agenzia';
    const testoF = safeMq(s.testoF || s.descrizione || `${label} proposto in esclusiva da Immobiliare Giancani.`);
    kandidati.push({
      id: `SHEET_${s.tabName || label}`,
      sourceKind: 'agenzia_sheet',
      badgeFonte: '🏠 Inserzione Agenzia (Sheet)',
      titolo: label.replace(/_/g, ' '),
      comune: s.zona || label,
      tipologia: s.tipoImmobile || label,
      superficie: s.metriQuadri ? safeMq(s.metriQuadri) : (parseMqNumerico(testoF) ? `${parseMqNumerico(testoF)} metri quadri` : '120 metri quadri'),
      prezzo: s.prezzo || 'Trattativa Riservata',
      testoColonnaF: testoF,
      tabName: s.tabName || s.name,
      foto_url: s.fotoUrl || './assets/icon-192.png',
      telefono: '+39 320 166 7156'
    });
  });

  // B. Da Archivio Colonna F
  (archivio || []).slice(0, 60).forEach((ar, idx) => {
    kandidati.push({
      id: `ARCH_${idx}`,
      sourceKind: 'archivio_colf',
      badgeFonte: '📄 Archivio Colonna F',
      titolo: `${ar.tipologia || 'Immobile'} — ${ar.zona || 'Favara'}`,
      comune: ar.zona || 'Favara',
      tipologia: ar.tipologia || 'Appartamento',
      superficie: parseMqNumerico(ar.testo) ? `${parseMqNumerico(ar.testo)} metri quadri` : '120 metri quadri',
      prezzo: ar.prezzo || 'Trattativa Riservata',
      testoColonnaF: safeMq(ar.testo),
      foto_url: './assets/icon-192.png',
      telefono: '+39 320 166 7156'
    });
  });

  // C. Da Venditori Privati Verificati (Cacciatori)
  (cacciatori || []).filter((x) => x.cat === 'privato' || x.cat === 'sospetto_agenzia').forEach((it) => {
    kandidati.push({
      id: it.id,
      sourceKind: 'privato_cacciatori',
      badgeFonte: (it.cat === 'privato' ? '👤 Venditore Privato' : '🕵️ Sospetto Privato') + (it.fonte && String(it.fonte).toLowerCase().includes('immobiliare.it') ? ' • Immobiliare.it' : ' (Cacciatori)'),
      titolo: it.titolo,
      comune: it.comune,
      tipologia: it.tipologia,
      superficie: safeMq(it.superficie),
      prezzo: it.prezzo,
      testoColonnaF: safeMq(it.descrizione),
      foto_url: it.foto_url,
      url: it.url,
      telefono: it.telefono,
      rawCacciatore: it
    });
  });

  const matched = [];
  for (const cand of kandidati) {
    let score = 0;
    const motivi = [];

    const haystack = `${cand.comune} ${cand.titolo} ${cand.testoColonnaF}`.toLowerCase();
    if (!cCom || cCom === 'tutti' || haystack.includes(cCom)) {
      score += 35;
      motivi.push(`📍 Zona (${cCom || 'Tutte'})`);
    }

    const tipHay = `${cand.tipologia} ${cand.titolo}`.toLowerCase();
    if (!cTip || cTip === 'tutte' || tipHay.includes(cTip.split(' ')[0])) {
      score += 25;
      motivi.push(`🏠 ${cand.tipologia}`);
    }

    const pNum = parseNumeroPulito(cand.prezzo);
    if (cBud > 0 && pNum > 0) {
      if (pNum <= cBud) {
        score += 25;
        motivi.push(`💰 In budget (${cand.prezzo})`);
      } else if (pNum <= cBud * 1.12) {
        score += 12;
        motivi.push(`💰 Quasi in budget (${cand.prezzo})`);
      } else {
        score -= 25;
      }
    } else {
      score += 10;
    }

    const mqNum = parseMqNumerico(cand.superficie);
    if (cMq > 0 && mqNum > 0) {
      if (mqNum >= cMq) {
        score += 15;
        motivi.push(`📐 ${mqNum} metri quadri`);
      } else if (mqNum >= cMq * 0.85) {
        score += 5;
      } else {
        score -= 10;
      }
    }

    if (score >= 45) {
      matched.push({
        ...cand,
        score: Math.min(100, Math.max(0, score)),
        motivi
      });
    }
  }

  matched.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    // Priorità alle inserzioni ufficiali dell'agenzia a parità di punteggio
    const aPri = a.sourceKind === 'agenzia_sheet' ? 1 : 0;
    const bPri = b.sourceKind === 'agenzia_sheet' ? 1 : 0;
    return bPri - aPri;
  });

  return matched.slice(0, 12);
}

/**
 * 🤝 Incrocio inverso: dato un immobile (da Venditori o Inserzioni), trova gli Acquirenti interessati
 */
export function trovaAcquirentiCompatibiliPerImmobile(immobile, acquirentiList = []) {
  const list = [];
  for (const acq of acquirentiList) {
    const res = calcolaIncrociPerAcquirente(acq, {
      cacciatori: immobile.cat ? [immobile] : [],
      sheetImmobili: immobile.tabName ? [immobile] : [],
      archivio: !immobile.cat && !immobile.tabName ? [immobile] : []
    });
    if (res.length > 0 && res[0].score >= 45) {
      list.push({ acquirente: acq, score: res[0].score, motivi: res[0].motivi });
    }
  }
  return list.sort((a, b) => b.score - a.score);
}

/**
 * 📲 Messaggio WhatsApp 1-Click per proporre un immobile compatibile all'Acquirente (Colonna F)
 */
export function costruisciMessaggioPropostaAcquirente(acq, immobile) {
  const saluto = getSalutoOrario();
  const mqTxt = safeMq(immobile.superficie) || 'ampia metratura in metri quadri';
  const colF = safeMq(immobile.testoColonnaF || immobile.descrizione || '').replace(/—\s*Immobiliare Giancani\s*$/i, '').trim();
  const body = `Gentile ${acq.nome}, ${saluto}! 👋

Sono Antonio Giancani di Immobiliare Giancani.
✨ Ho trovato una proposta perfettamente in linea con la Sua ricerca (${acq.tipologia || 'Immobile'} a ${acq.comune || 'Favara/Agrigento'}):

🏡 ${immobile.titolo}
📍 Comune / Zona: ${immobile.comune || acq.comune}
📐 Superficie: ${mqTxt}
💰 Prezzo: ${immobile.prezzo || 'Trattativa Riservata'}

📝 Descrizione:
${colF}

📅 Mi faccia sapere se desidera fissare un sopralluogo o ricevere il video tour completo!
📺 Guarda la nostra Diretta TV Live: https://tv-immobiliare-giancani.pages.dev/verticale.html
📞 Chiamata / WhatsApp: +39 320 166 7156

— Immobiliare Giancani`;
  return safeMq(body);
}
