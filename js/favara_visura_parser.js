/**
 * Immobiliare Giancani — Parser Visura PDF, Decoder Codice Fiscale (Data, Età, Luogo di nascita)
 * e Cascata di Ricerca Anti-Omonimia (Rubrica Android → Rubrica VCF → Facebook / Google)
 *
 * — Immobiliare Giancani
 */
(function () {
  const VISURE_STORAGE_KEY = 'GIANCANI_FAVARA_VISURE_IMPORTED_V1';

  const MONTH_MAP = { A: 1, B: 2, C: 3, D: 4, E: 5, H: 6, L: 7, M: 8, P: 9, R: 10, S: 11, T: 12 };
  const OMOCODIA_MAP = { L: '0', M: '1', N: '2', P: '3', Q: '4', R: '5', S: '6', T: '7', U: '8', V: '9' };

  // Codici catastali Belfiore verificati (Comuni AG, principali città italiane e Stati esteri principali)
  const BELFIORE_IT = {
    D514: 'Favara (AG)', A089: 'Agrigento (AG)', A351: 'Aragona (AG)', E209: 'Grotte (AG)',
    F299: 'Porto Empedocle (AG)', B602: 'Canicattì (AG)', C928: 'Comitini (AG)', I185: 'Santa Elisabetta (AG)',
    B427: 'Caltabellotta (AG)', E573: 'Licata (AG)', G282: 'Palma di Montechiaro (AG)', G284: 'Palmanova (UD)', H148: 'Racalmuto (AG)',
    H159: 'Raffadali (AG)', H168: 'Ravanusa (AG)', H205: 'Realmonte (AG)', H269: 'Ribera (AG)', I533: 'Sciacca (AG)',
    I723: 'Siculiana (AG)', E431: 'Lampedusa e Linosa (AG)',
    A192: 'Alessandria della Rocca (AG)', B042: 'Bivona (AG)', B275: 'Burgio (AG)', B411: 'Calamonaci (AG)',
    B577: 'Camastra (AG)', B579: 'Cammarata (AG)', B643: 'Campobello di Licata (AG)', C341: 'Casteltermini (AG)',
    C351: 'Catania (CT)', C361: 'Castrofilippo (AG)', C429: 'Cattolica Eraclea (AG)', C675: 'Cianciana (AG)',
    D960: 'Gela (CL)', E379: 'Joppolo Giancaxio (AG)', E618: 'Lucca Sicula (AG)', F126: 'Menfi (AG)',
    F417: 'Montallegro (AG)', F455: 'Montevago (AG)', F845: 'Naro (AG)', G273: 'Palermo (PA)',
    G282: 'Palazzo Adriano (PA)', G635: 'Ribera (AG)', H290: 'Sambuca di Sicilia (AG)', H793: 'San Biagio Platani (AG)',
    H914: 'San Giovanni Gemini (AG)', I220: 'Sant\'Angelo Muxaro (AG)', I314: 'Santo Stefano Quisquina (AG)',
    I356: 'Santo Stefano Quisquina (AG)', L950: 'Villafranca Sicula (AG)', B429: 'Caltanissetta (CL)',
    D423: 'Enna (EN)', F158: 'Messina (ME)', H163: 'Ragusa (RG)', I754: 'Siracusa (SR)',
    L331: 'Trapani (TP)', H501: 'Roma (RM)', F205: 'Milano (MI)', L219: 'Torino (TO)',
    F839: 'Napoli (NA)', A944: 'Bologna (BO)', D612: 'Firenze (FI)', D969: 'Genova (GE)',
    A662: 'Bari (BA)', L736: 'Venezia (VE)', L781: 'Verona (VR)', B157: 'Brescia (BS)',
    A794: 'Bergamo (BG)', G224: 'Padova (PD)', L112: 'Taranto (TA)', A390: 'Arezzo (AR)',
    L424: 'Trieste (TS)', D704: 'Forlì (FC)', E506: 'Lecco (LC)', G337: 'Parma (PR)',
    F257: 'Modena (MO)', H223: 'Reggio Calabria (RC)', I452: 'Siena (SI)',
    E625: 'Lucca (LU)', G702: 'Pisa (PI)', A271: 'Ancona (AN)', G478: 'Perugia (PG)',
    B354: 'Cagliari (CA)', G942: 'Prato (PO)',
  };

  const BELFIORE_ESTERO = {
    Z100: { name: 'Albania', flag: '🇦🇱' },
    Z102: { name: 'Austria', flag: '🇦🇹' },
    Z103: { name: 'Belgio', flag: '🇧🇪' },
    Z104: { name: 'Bulgaria', flag: '🇧🇬' },
    Z106: { name: 'Cecoslovacchia', flag: '🇨🇿' },
    Z107: { name: 'Danimarca', flag: '🇩🇰' },
    Z110: { name: 'Francia', flag: '🇫🇷' },
    Z112: { name: 'Germania', flag: '🇩🇪' },
    Z114: { name: 'Regno Unito', flag: '🇬🇧' },
    Z115: { name: 'Grecia', flag: '🇬🇷' },
    Z116: { name: 'Irlanda', flag: '🇮🇪' },
    Z120: { name: 'Lussemburgo', flag: '🇱🇺' },
    Z121: { name: 'Malta', flag: '🇲🇹' },
    Z125: { name: 'Norvegia', flag: '🇳🇴' },
    Z126: { name: 'Paesi Bassi', flag: '🇳🇱' },
    Z127: { name: 'Polonia', flag: '🇵🇱' },
    Z128: { name: 'Portogallo', flag: '🇵🇹' },
    Z129: { name: 'Romania', flag: '🇷🇴' },
    Z131: { name: 'Spagna', flag: '🇪🇸' },
    Z132: { name: 'Svezia', flag: '🇸🇪' },
    Z133: { name: 'Svizzera', flag: '🇨🇭' },
    Z138: { name: 'Ucraina', flag: '🇺🇦' },
    Z139: { name: 'Russia', flag: '🇷🇺' },
    Z149: { name: 'Croazia', flag: '🇭🇷' },
    Z154: { name: 'Ex-URSS / Russia', flag: '🇷🇺' },
    Z243: { name: 'Turchia', flag: '🇹🇷' },
    Z210: { name: 'Cina', flag: '🇨🇳' },
    Z301: { name: 'Algeria', flag: '🇩🇿' },
    Z326: { name: 'Libia', flag: '🇱🇾' },
    Z330: { name: 'Marocco', flag: '🇲🇦' },
    Z336: { name: 'Egitto', flag: '🇪🇬' },
    Z347: { name: 'Sudafrica', flag: '🇿🇦' },
    Z352: { name: 'Tunisia', flag: '🇹🇳' },
    Z401: { name: 'Canada', flag: '🇨🇦' },
    Z404: { name: "Stati Uniti d'America", flag: '🇺🇸' },
    Z600: { name: 'Argentina', flag: '🇦🇷' },
    Z602: { name: 'Brasile', flag: '🇧🇷' },
    Z614: { name: 'Venezuela', flag: '🇻🇪' },
    Z700: { name: 'Australia', flag: '🇦🇺' },
  };

  function normKey(s) {
    return String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function deOmo(ch) {
    return OMOCODIA_MAP[ch] ?? ch;
  }

  function computeAge(day, month, year) {
    const now = new Date();
    let age = now.getFullYear() - year;
    const m = now.getMonth() + 1;
    if (m < month || (m === month && now.getDate() < day)) age -= 1;
    return (age >= 0 && age <= 125) ? age : null;
  }

  function decodeCodiceFiscale(rawCf, fallbackDob = '') {
    const cf = String(rawCf || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    let dob = String(fallbackDob || '').trim();
    let year = null, month = null, day = null, sex = '', luogo = '', belfiore = '', isEstero = false, flag = '🇮🇹', searchPlace = '';

    if (cf.length === 16 && /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(cf)) {
      const yy = parseInt(deOmo(cf[6]) + deOmo(cf[7]), 10);
      month = MONTH_MAP[cf[8]] || null;
      let dd = parseInt(deOmo(cf[9]) + deOmo(cf[10]), 10);
      if (!isNaN(dd)) {
        sex = dd > 40 ? 'F' : 'M';
        day = dd > 40 ? dd - 40 : dd;
      }
      if (!isNaN(yy) && month && day) {
        const curYY = new Date().getFullYear() % 100;
        year = (yy <= curYY - 12 ? 2000 + yy : 1900 + yy);
        // Se c'è già una data esplicita a 4 cifre dal documento, usiamo l'anno esatto
        const fm = dob.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
        if (fm) {
          day = parseInt(fm[1], 10);
          month = parseInt(fm[2], 10);
          year = parseInt(fm[3], 10);
        }
        dob = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
      }
      belfiore = cf[11] + deOmo(cf[12]) + deOmo(cf[13]) + deOmo(cf[14]);
      if (belfiore.startsWith('Z')) {
        isEstero = true;
        const est = BELFIORE_ESTERO[belfiore];
        luogo = est ? est.name : `Stato estero (${belfiore})`;
        flag = est ? est.flag : '🌍';
        searchPlace = est ? est.name : '';
      } else if (BELFIORE_IT[belfiore]) {
        luogo = BELFIORE_IT[belfiore];
        flag = '🇮🇹';
        searchPlace = luogo.replace(/\s*\([A-Z]{2}\)$/, '');
      } else {
        luogo = `Comune codice ${belfiore}`;
        flag = '🇮🇹';
        searchPlace = '';
      }
    } else if (dob) {
      const fm = dob.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
      if (fm) {
        day = parseInt(fm[1], 10);
        month = parseInt(fm[2], 10);
        year = parseInt(fm[3], 10);
      }
    }

    const age = (year && month && day) ? computeAge(day, month, year) : null;
    return {
      cf: cf || '',
      dob,
      day,
      month,
      year,
      age,
      sex,
      belfiore,
      luogo,
      searchPlace,
      isEstero,
      flag,
      isValid: Boolean(dob || luogo),
    };
  }

  function classifyParcelType(props) {
    if (!props) return 'terreno';
    if (props.a) return 'pubblico';
    if (props.s && props.s.length > 0) return 'fabbricato';
    const cats = (props.ow || []).map((o) => String(o.cat || '').toUpperCase()).join(' ');
    if (/\b(?:A\/[1-9]|B\/[1-8]|C\/[1-7]|D\/[1-9]|E\/[1-9]|F\/[1-5]|ENTE URBANO|FABB|FABBRIC|AREA URB|UNITÀ|ABITAZ)\b/.test(cats)) {
      return 'fabbricato';
    }
    if (/\b(?:SEMIN|VIGNET|MANDORL|ULIVET|PASCOL|ORTO|INCOLT|FICOD|AGRUM|BOSCO|PRATO|FRUTTET)\b/.test(cats)) {
      return 'terreno';
    }
    // Euristica geometrica per particelle senza categoria caricata: lotti piccoli (<380 metri quadri) in genere sono fabbricati
    const mq = Number(props.mq || 0);
    if (mq > 0 && mq <= 380) return 'fabbricato';
    return 'terreno';
  }

  // === Parser PDF offline puro JS (FlateDecode via DecompressionStream) ===
  function decodePdfString(str) {
    return str
      .replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t')
      .replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '\\')
      .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
  }
  function decodePdfHex(hex) {
    const clean = hex.replace(/\s+/g, '');
    if (clean.toUpperCase().startsWith('FEFF')) {
      let out = '';
      for (let i = 4; i + 3 < clean.length; i += 4) {
        out += String.fromCharCode(parseInt(clean.slice(i, i + 4), 16));
      }
      return out;
    }
    let out = '';
    for (let i = 0; i + 1 < clean.length; i += 2) {
      const code = parseInt(clean.slice(i, i + 2), 16);
      if (code >= 32 && code < 255) out += String.fromCharCode(code);
    }
    return out;
  }
  function extractTextOperators(content) {
    const parts = [];
    const reTj = /\(((?:\\.|[^\\()])*)\)\s*Tj|<([0-9A-Fa-f\s]+)>\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
    let m;
    while ((m = reTj.exec(content)) !== null) {
      if (m[1] != null) parts.push(decodePdfString(m[1]));
      else if (m[2] != null) parts.push(decodePdfHex(m[2]));
      else if (m[3] != null) {
        const inner = m[3];
        const reIn = /\(((?:\\.|[^\\()])*)\)|<([0-9A-Fa-f\s]+)>/g;
        let mi;
        while ((mi = reIn.exec(inner)) !== null) {
          if (mi[1] != null) parts.push(decodePdfString(mi[1]));
          else if (mi[2] != null) parts.push(decodePdfHex(mi[2]));
        }
      }
      parts.push(' ');
    }
    return parts.join('').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
  }
  async function inflateBytes(u8) {
    if (typeof DecompressionStream === 'undefined') return '';
    for (const fmt of ['deflate', 'deflate-raw']) {
      try {
        const ds = new DecompressionStream(fmt);
        const writer = ds.writable.getWriter();
        writer.write(u8);
        writer.close();
        const buf = await new Response(ds.readable).arrayBuffer();
        return new TextDecoder('latin1').decode(buf);
      } catch {}
    }
    return '';
  }

  async function extractTextFromPdfFile(file) {
    const name = String(file?.name || '').toLowerCase();
    if (!name.endsWith('.pdf')) {
      return await file.text();
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    const raw = new TextDecoder('latin1').decode(buf);
    const outChunks = [];

    const reStream = /stream\r?\n/g;
    let m;
    while ((m = reStream.exec(raw)) !== null) {
      const start = m.index + m[0].length;
      const end = raw.indexOf('endstream', start);
      if (end === -1) break;
      let sliceEnd = end;
      if (buf[sliceEnd - 1] === 10) sliceEnd--;
      if (buf[sliceEnd - 1] === 13) sliceEnd--;
      if (sliceEnd <= start) continue;

      const header = raw.slice(Math.max(0, m.index - 220), m.index);
      const isFlate = /FlateDecode/i.test(header);
      const isImage = /\/Subtype\s*\/Image/i.test(header);
      if (isImage) continue;

      let textStream = '';
      if (isFlate) {
        textStream = await inflateBytes(buf.subarray(start, sliceEnd));
      } else {
        textStream = raw.slice(start, sliceEnd);
      }
      if (textStream && (textStream.includes('Tj') || textStream.includes('TJ'))) {
        const txt = extractTextOperators(textStream);
        if (txt) outChunks.push(txt);
      }
    }
    return outChunks.join('\n').trim();
  }

  function parseVisuraText(rawText, fallbackFg = '', fallbackPart = '') {
    const text = String(rawText || '').replace(/\r/g, '\n');
    const up = text.toUpperCase();

    const fgM = up.match(/(?:FOGLIO|FG\.?)\s*[:.]?\s*(\d{1,3})/);
    const ptM = up.match(/(?:PARTICELLA|PART\.?|P\.LLA|MAPPALE)\s*[:.]?\s*(\d{1,5})/);
    const subM = up.match(/(?:SUBALTERNO|SUB\.?)\s*[:.]?\s*(\d{1,4})/);
    const catM = up.match(/\b([A-F]\/[1-9]|SEMINATIVO|VIGNETO|MANDORLETO|ULIVETO|ENTE URBANO|PASCOLO|AREA URBANA)\b/);
    const mqM = text.match(/(\d+(?:[.,]\d+)?)\s*(?:m2|mq|m²|metri\s+quadri)/i);

    const foglio = fgM ? String(Number(fgM[1])).padStart(4, '0') : (fallbackFg ? String(Number(fallbackFg)).padStart(4, '0') : '');
    const particella = ptM ? String(Number(ptM[1])) : String(fallbackPart || '');
    const sub = subM ? String(Number(subM[1])) : '';
    const cat = catM ? catM[1] : '';
    const mq = mqM ? parseFloat(mqM[1].replace(',', '.')) : null;

    // Estrai tutti i Codici Fiscali da 16 caratteri + Nome/Cognome immediatamente precedente o sulla stessa riga
    const cfRegex = /\b([A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z])\b/g;
    const seenCf = new Set();
    const owners = [];
    let m;
    while ((m = cfRegex.exec(up)) !== null) {
      const cf = m[1];
      if (seenCf.has(cf)) continue;
      seenCf.add(cf);

      const beforeRaw = text.slice(Math.max(0, m.index - 160), m.index);
      const lastLineBefore = beforeRaw.split('\n').pop() || '';
      const before = beforeRaw.replace(/\n/g, ' ');
      const after = text.slice(m.index + 16, m.index + 100).replace(/\n/g, ' ');
      const quotaM = after.match(/\b(\d{1,4}\s*\/\s*\d{1,4})\b/);

      // Usa una data esplicita solo se compatibile con l'anno del Codice Fiscale (evita date di altri proprietari)
      const cfYY = deOmo(cf[6]) + deOmo(cf[7]);
      const dobCandidates = [...(lastLineBefore + ' ' + after).matchAll(/(\d{2})[\/\-](\d{2})[\/\-](\d{4})/g)];
      const matchingDob = dobCandidates.find((d) => d[3].slice(-2) === cfYY);

      // Isola la porzione che appartiene davvero a QUESTO proprietario (dopo eventuale CF precedente o etichetta INTESTATI)
      let seg = lastLineBefore.length >= 8 ? lastLineBefore : before;
      seg = seg
        .replace(/^.*(?:INTESTAT[OI]|PROPRIETARI[OI]|TITOLARI?)\s*[:\-]?\s*/i, '')
        .replace(/^.*[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]\b[^A-Za-zÀ-ÿ]*/i, '')
        .replace(/\(?\s*(?:C\.?\s*F\.?|CODICE\s+FISCALE|NAT[OA]\s+(?:A|IN)|DIRITTO|PROPRIET[AÀ']|USUFRUTTO|NUDA\s+PROPRIET).*$/i, '')
        .replace(/[^A-Za-zÀ-ÿ' ]+/g, ' ')
        .trim();

      let cognome = '', nome = '';
      const tokens = seg.split(/\s+/).filter((t) => t.length >= 2 && !/^(?:IL|LO|LA|DI|DA|IN|PER|CON|DEL|DEI|DELLA|DAL|SU|AL|ALL|VIA|DELLE|SIG|SRL|SPA|SAS|DITTA)$/i.test(t));
      if (tokens.length >= 2) {
        cognome = tokens[tokens.length - 2];
        nome = tokens[tokens.length - 1];
        // Se c'è un cognome composto tipo "DI STEFANO" / "DE LUCA" / "LA ROSA"
        if (tokens.length >= 3 && /^(?:DI|DE|DA|LA|LO|DEL|SAN)$/i.test(tokens[tokens.length - 3])) {
          cognome = `${tokens[tokens.length - 3]} ${cognome}`;
        }
      } else if (tokens.length === 1) {
        cognome = tokens[0];
      }
      const cap = (w) => w.toLowerCase().replace(/(^|[\s'-])([a-zà-ÿ])/g, (x, p1, p2) => p1 + p2.toUpperCase());
      const dec = decodeCodiceFiscale(cf, matchingDob ? matchingDob[0] : '');

      owners.push({
        sub,
        cat,
        cognome: cap(cognome),
        nome: cap(nome),
        cf,
        dob: dec.dob,
        age: dec.age,
        luogo: dec.luogo,
        isEstero: dec.isEstero,
        flag: dec.flag,
        quota: quotaM ? quotaM[1].replace(/\s+/g, '') : '',
        tel1: '',
        tel2: '',
        fonte: 'Visura AdE importata sul dispositivo',
      });
    }

    return { foglio, particella, sub, cat, mq, owners };
  }

  function loadImportedVisure() {
    try { return JSON.parse(localStorage.getItem(VISURE_STORAGE_KEY) || '{}') || {}; } catch { return {}; }
  }
  function saveImportedVisura(foglio, particella, owners) {
    if (!foglio || !particella || !owners?.length) return;
    const store = loadImportedVisure();
    const key = `${String(Number(foglio)).padStart(4, '0')}_${String(particella).trim()}`;
    const existing = store[key] || [];
    const seen = new Set(existing.map((o) => `${o.cf}_${o.cognome}_${o.nome}`));
    for (const ow of owners) {
      const k = `${ow.cf}_${ow.cognome}_${ow.nome}`;
      if (!seen.has(k)) {
        seen.add(k);
        existing.push(ow);
      }
    }
    store[key] = existing;
    try { localStorage.setItem(VISURE_STORAGE_KEY, JSON.stringify(store)); } catch {}
  }
  function getImportedOwnersForParcel(foglio, particella) {
    const store = loadImportedVisure();
    const key = `${String(Number(foglio)).padStart(4, '0')}_${String(particella).trim()}`;
    return store[key] || [];
  }

  // === Ricerca automatica a cascata in Rubrica (Android nativo + VCF/CSV + Archivio Favara) ===
  function searchPhonebookCascade(cognome, nome, allRubrica, searchIdxParticelle) {
    const c = normKey(cognome);
    const n = normKey(nome);
    const matches = [];
    const seen = new Set();

    // 1. Rubrica NATIVA del telefono Android (READ_CONTACTS)
    if (c && window.GiancaniNative && typeof window.GiancaniNative.searchContactsByName === 'function') {
      try {
        const rawJson = window.GiancaniNative.searchContactsByName(cognome || '', nome || '');
        const arr = rawJson ? JSON.parse(rawJson) : [];
        for (const item of arr) {
          const tel = String(item.tel || '').trim();
          const label = String(item.nome || '').trim();
          const k = `${tel.replace(/\D/g, '')}_${normKey(label)}`;
          if (!tel || seen.has(k)) continue;
          seen.add(k);
          const ln = normKey(label);
          const exact = Boolean(c && ln.includes(c) && n && ln.includes(n));
          matches.push({ nome: label, tel, fonte: '📱 Rubrica Telefono Android', score: exact ? 4 : 2, exact });
        }
      } catch {}
    }

    // 2. Rubrica importata (.vcf/.csv) e rubrica locale
    for (const r of (allRubrica || [])) {
      const rn = normKey(r.nome);
      if (c.length >= 3 && rn.includes(c)) {
        const exact = Boolean(n && rn.includes(n));
        const k = `${String(r.tel || '').replace(/\D/g, '')}_${rn}`;
        if (!seen.has(k)) {
          seen.add(k);
          matches.push({ nome: r.nome, tel: r.tel, fonte: r.fonte || 'Rubrica VCF/CSV', score: exact ? 3 : 1, exact });
        }
      }
    }

    // 3. Altri immobili Favara con stesso cognome e telefono già noto
    for (const pt of (searchIdxParticelle || [])) {
      for (const ow of (pt.ow || [])) {
        if (!ow.tel1) continue;
        const oc = normKey(ow.cognome);
        const on = normKey(ow.nome);
        if (c.length >= 3 && oc === c) {
          const exact = Boolean(n && on === n);
          const k = `${String(ow.tel1).replace(/\D/g, '')}_${oc}_${on}`;
          if (!seen.has(k)) {
            seen.add(k);
            matches.push({
              nome: `${ow.cognome} ${ow.nome} (Fg.${Number(pt.f)} P.${pt.p})`,
              tel: ow.tel1,
              fonte: 'Archivio Catasto Favara',
              score: exact ? 3 : 1,
              exact,
            });
          }
        }
      }
    }

    matches.sort((a, b) => b.score - a.score);
    return matches.slice(0, 8);
  }

  function buildIdentityHighlightHtml(ow) {
    const dec = decodeCodiceFiscale(ow.cf, ow.dob);
    const dobTxt = dec.dob || ow.dob || 'n/d';
    const ageTxt = dec.age != null ? `${dec.age} anni` : 'n/d';
    const placeTxt = dec.luogo || 'n/d';
    const cardBg = dec.isEstero ? 'linear-gradient(135deg,#fffbeb,#fef3c7)' : '#f0f9ff';
    const cardBorder = dec.isEstero ? '#f59e0b' : '#7dd3fc';
    return `
      <div class="gm-id-box" style="background:${cardBg};border:1.5px solid ${cardBorder};">
        <div class="gm-id-grid">
          <div><small>🎂 Data di nascita</small><strong>${esc(dobTxt)}</strong></div>
          <div><small>⏳ Età presunta</small><strong>${esc(ageTxt)}</strong></div>
          <div style="grid-column:span 2;"><small>📍 Luogo di nascita</small><strong>${esc(dec.flag)} ${esc(placeTxt)}</strong></div>
        </div>
        ${dec.isEstero ? `<div class="gm-estero-tip">🌍 <strong>NATO ALL'ESTERO (${esc(placeTxt)}):</strong> cerca su Facebook/Google anche in questa nazione per evitare omonimie!</div>` : ''}
      </div>
    `;
  }

  function buildOwnerSearchCascadeHtml(ow, f, p, mq, matches) {
    const dec = decodeCodiceFiscale(ow.cf, ow.dob);
    const fullName = `${ow.cognome || ''} ${ow.nome || ''}`.trim();
    const yearStr = dec.year ? String(dec.year) : '';
    const placeShort = dec.searchPlace || (dec.isEstero ? dec.luogo : 'Favara');

    const fbPlace = `https://www.facebook.com/search/people/?q=${encodeURIComponent(`${fullName} ${placeShort}`)}`;
    const fbFav = `https://www.facebook.com/search/people/?q=${encodeURIComponent(`${fullName} Favara`)}`;
    const fbYear = `https://www.facebook.com/search/people/?q=${encodeURIComponent(`${fullName}${yearStr ? ' ' + yearStr : ''}`)}`;
    const ggPlace = `https://www.google.com/search?q=${encodeURIComponent(`"${fullName}" "${placeShort}"`)}`;
    const ggTel = `https://www.google.com/search?q=${encodeURIComponent(`"${fullName}" Favara telefono OR cellulare`)}`;
    const pbUrl = `https://www.paginebianche.it/ricerca?qs=${encodeURIComponent(fullName)}&dv=Favara`;

    const hasExact = matches.some((m) => m.exact);
    let rubHtml = '';
    if (matches.length) {
      rubHtml = `
        <div class="gm-rubrica-head ${hasExact ? 'is-exact' : ''}">
          ${hasExact ? '✅ Trovato in Rubrica (Cognome + Nome)!' : '🔎 Possibili Omonimi in Rubrica ("Forse è questo"): '}
        </div>
        ${matches.map((h) => `
          <div class="gm-homonym" style="${h.exact ? 'background:#dcfce7;border-color:#059669;' : ''}">
            <div>
              <strong>${esc(h.nome)}</strong>${h.exact ? ' <span class="gm-badge gm-badge-green">ESATTO</span>' : ''}<br>
              <span style="color:#475569;">${esc(h.tel)} · ${esc(h.fonte)}</span>
            </div>
            <button type="button" class="gm-act-btn" data-use-tel="${esc(h.tel)}">Usa</button>
          </div>
        `).join('')}
      `;
    } else {
      rubHtml = `
        <div class="gm-rubrica-empty">
          📵 Nessun riscontro per <strong>${esc(fullName)}</strong> nella tua Rubrica → <strong>avvia subito ricerca su Facebook o Google</strong> qui sotto:
        </div>
      `;
    }

    const musePrompt = [
      `Ciao Muse, verifica fonti pubbliche anti-omonimia per questo proprietario:`,
      `- Nome e Cognome: ${fullName}`,
      `- Data di nascita: ${dec.dob || 'n/d'} (Età presunta: ${dec.age != null ? dec.age + ' anni' : 'n/d'})`,
      `- Luogo di nascita: ${dec.luogo || 'n/d'}${dec.isEstero ? ' [ESTERO - cerca anche lì!]' : ''}`,
      `- Codice Fiscale: ${ow.cf || 'n/d'}`,
      `- Immobile: Favara (D514) Foglio ${Number(f)}, Particella ${p}${ow.sub ? ', Sub ' + ow.sub : ''} (${mq} metri quadri)`,
      `Obiettivo: trovare possibili numeri di telefono pubblici, residenza attuale o profilo social corretto.`,
      `— Immobiliare Giancani`,
    ].join('\n');

    return `
      ${rubHtml}
      <div class="gm-actions" style="margin-top:7px;border-top:1px dashed #cbd5e1;padding-top:6px;">
        ${dec.isEstero ? `<a class="gm-act-btn" style="background:#f59e0b;color:#0f172a;border-color:#b45309;font-weight:900;" href="${fbPlace}" target="_blank" rel="noopener">f Facebook ${esc(dec.flag)} ${esc(placeShort)}</a>` : ''}
        <a class="gm-act-btn gm-act-fb" href="${fbFav}" target="_blank" rel="noopener">f Facebook Favara</a>
        <a class="gm-act-btn gm-act-fb" href="${fbYear}" target="_blank" rel="noopener">f Facebook ${yearStr ? esc(yearStr) : 'Nome'}</a>
        <a class="gm-act-btn" style="background:#fff;border-color:#4285f4;color:#1d4ed8;font-weight:800;" href="${ggPlace}" target="_blank" rel="noopener">🔎 Google ${esc(placeShort)}</a>
        <a class="gm-act-btn" style="background:#fff;border-color:#34a853;color:#065f46;" href="${ggTel}" target="_blank" rel="noopener">🔎 Google Tel</a>
        <a class="gm-act-btn" href="${pbUrl}" target="_blank" rel="noopener">☎️ PagineBianche</a>
        <button type="button" class="gm-act-btn gm-btn-muse" data-ask-muse="${esc(musePrompt)}" data-muse-title="${esc(fullName)}">✨ Chiedi a Muse</button>
      </div>
    `;
  }

  window.FavaraVisuraParser = {
    decodeCodiceFiscale,
    classifyParcelType,
    extractTextFromPdfFile,
    parseVisuraText,
    loadImportedVisure,
    saveImportedVisura,
    getImportedOwnersForParcel,
    searchPhonebookCascade,
    buildIdentityHighlightHtml,
    buildOwnerSearchCascadeHtml,
  };
})();
