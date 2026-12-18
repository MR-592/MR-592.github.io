/* optiCAD – accesso utenti.
 * Stesso schema di optiLine, ma con utenti e file chiavi SEPARATI (opticad/chiavi.json).
 * - Una "chiave madre" casuale (AES-GCM 256) cifra il token GitHub.
 * - Ogni utente ha una copia della chiave madre cifrata con la sua password (PBKDF2-SHA256).
 * - Un codice di recupero (mostrato una sola volta) cifra un'altra copia per l'admin.
 * Nel file pubblico ci sono solo dati cifrati: senza una password valida non si legge nulla.
 */
const Auth = (() => {
  const REPO = { owner: 'MR-592', repo: 'MR-592.github.io', branch: 'main', path: 'opticad/chiavi.json' };
  const ITER = 600000;
  const te = new TextEncoder(), td = new TextDecoder();
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));

  let chiavi = null;      // contenuto di chiavi.json
  let sha = null;         // versione del file su GitHub (serve per salvarlo)
  let sessione = null;    // { utente, ruolo, master, token }

  async function derive(password, salt, iter) {
    const base = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']);
  }
  async function enc(key, bytes) {
    const iv = rnd(12);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function dec(key, o) {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, key, unb64(o.ct)));
  }
  const importMaster = (raw, extractable) =>
    crypto.subtle.importKey('raw', raw, 'AES-GCM', extractable, ['encrypt', 'decrypt']);

  async function wrapFor(password, masterRaw) {
    const salt = rnd(16);
    const k = await derive(password, salt, ITER);
    return { salt: b64(salt), ...(await enc(k, masterRaw)) };
  }
  async function unwrapWith(password, rec, iter) {
    const k = await derive(password, unb64(rec.salt), iter || ITER);
    return dec(k, rec); // byte della chiave madre
  }

  /* ---------- file chiavi.json ---------- */
  async function carica() {
    const r = await fetch('chiavi.json?t=' + Date.now(), { cache: 'no-store' });
    if (r.status === 404) { chiavi = null; return null; }
    if (!r.ok) throw new Error('Non riesco a leggere le chiavi di accesso (errore ' + r.status + ').');
    chiavi = await r.json();
    return chiavi;
  }
  const esiste = () => !!chiavi;

  /* ---------- GitHub ---------- */
  async function gh(token, url, opt = {}) {
    const r = await fetch('https://api.github.com' + url, {
      method: opt.method || 'GET', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
        ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opt.body ? JSON.stringify(opt.body) : undefined
    });
    if (!r.ok) {
      const e = new Error(r.status === 401 ? 'Il token GitHub non è valido o è scaduto.'
        : r.status === 403 || r.status === 404 ? 'Il token GitHub non ha il permesso di scrivere su ' + REPO.owner + '/' + REPO.repo + '.'
        : 'Errore GitHub ' + r.status + '.');
      e.status = r.status; throw e;
    }
    return r.status === 204 ? null : r.json();
  }
  const contentsUrl = () => `/repos/${REPO.owner}/${REPO.repo}/contents/${REPO.path}`;
  async function leggiSha(token) {
    try { return (await gh(token, contentsUrl() + '?ref=' + REPO.branch)).sha; }
    catch (e) { if (e.status === 404) return null; throw e; }
  }
  async function salva(token, dati, messaggio) {
    dati.aggiornato = new Date().toISOString();
    const testo = JSON.stringify(dati, null, 2) + '\n';
    const content = btoa(unescape(encodeURIComponent(testo)));
    const s = await leggiSha(token);
    const r = await gh(token, contentsUrl(), { method: 'PUT',
      body: { message: 'optiCAD: ' + messaggio, content, branch: REPO.branch, ...(s ? { sha: s } : {}) } });
    sha = r.content.sha; chiavi = dati;
  }

  /* ---------- codice di recupero ---------- */
  function nuovoCodice() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const b = rnd(20); let s = '';
    for (let i = 0; i < 20; i++) s += A[b[i] % A.length] + ((i % 5 === 4 && i < 19) ? '-' : '');
    return s;
  }
  const pulisciCodice = c => c.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{5})(?=.)/g, '$1-');

  /* ---------- primo avvio ---------- */
  async function primoAvvio(utente, password, token) {
    await gh(token, `/repos/${REPO.owner}/${REPO.repo}`); // controlla che il token funzioni
    const masterRaw = rnd(32);
    const master = await importMaster(masterRaw, false);
    const codice = nuovoCodice();
    const dati = {
      app: 'optiCAD', tipo: 'chiavi di accesso', versione: 1,
      nota: 'File cifrato: senza una password valida non contiene informazioni leggibili.',
      iter: ITER,
      tok: await enc(master, te.encode(token)),
      utenti: { [utente]: { ruolo: 'admin', ...(await wrapFor(password, masterRaw)) } },
      recupero: await wrapFor(pulisciCodice(codice), masterRaw)
    };
    await salva(token, dati, 'primo avvio, creato utente ' + utente);
    sessione = { utente, ruolo: 'admin', master, token };
    return codice;
  }

  /* ---------- accesso ---------- */
  async function apriSessione(utente, masterRaw) {
    const master = await importMaster(masterRaw, false);
    const token = td.decode(await dec(master, chiavi.tok));
    sessione = { utente, ruolo: chiavi.utenti[utente]?.ruolo || 'utente', master, token };
    return sessione;
  }
  async function accedi(utente, password, ricorda) {
    const rec = chiavi?.utenti?.[utente];
    let raw = null;
    if (rec) { try { raw = await unwrapWith(password, rec, chiavi.iter); } catch (e) { raw = null; } }
    if (!raw) throw new Error('Utente o password non corretti.');
    const s = await apriSessione(utente, raw);
    if (ricorda) await Ricorda.salva(utente, raw); else await Ricorda.cancella();
    return s;
  }
  async function riprendi() {
    const r = await Ricorda.leggi();
    if (!r || !chiavi?.utenti?.[r.utente]) return null;
    try {
      // verifica che la chiave ricordata apra ancora il token (password cambiate, utente rimosso...)
      const raw = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.iv }, r.chiave, r.ct));
      return await apriSessione(r.utente, raw);
    } catch (e) { await Ricorda.cancella(); return null; }
  }
  async function esci() { sessione = null; await Ricorda.cancella(); }

  async function recupera(codice, nuovaPassword) {
    let raw;
    try { raw = await unwrapWith(pulisciCodice(codice), chiavi.recupero, chiavi.iter); }
    catch (e) { throw new Error('Codice di recupero non corretto.'); }
    const admin = Object.keys(chiavi.utenti).find(u => chiavi.utenti[u].ruolo === 'admin');
    const s = await apriSessione(admin, raw);
    const dati = structuredClone(chiavi);
    dati.utenti[admin] = { ruolo: 'admin', ...(await wrapFor(nuovaPassword, raw)) };
    await salva(s.token, dati, 'password admin reimpostata col codice di recupero');
    return admin;
  }

  /* ---------- gestione utenti (serve la chiave madre in chiaro: la ricaviamo di nuovo) ---------- */
  async function masterRawCorrente(password) {
    return unwrapWith(password, chiavi.utenti[sessione.utente], chiavi.iter);
  }
  async function aggiungiUtente(miaPassword, utente, password, ruolo) {
    if (sessione?.ruolo !== 'admin') throw new Error('Solo l\'amministratore può aggiungere utenti.');
    if (!/^[a-zA-Z0-9._-]{2,30}$/.test(utente)) throw new Error('Nome utente: 2–30 caratteri, solo lettere, numeri, punto, trattino.');
    let raw; try { raw = await masterRawCorrente(miaPassword); } catch (e) { throw new Error('La tua password non è corretta.'); }
    const dati = structuredClone(chiavi);
    dati.utenti[utente] = { ruolo: ruolo === 'admin' ? 'admin' : 'utente', ...(await wrapFor(password, raw)) };
    await salva(sessione.token, dati, 'utente ' + utente + ' aggiunto/aggiornato');
  }
  async function rimuoviUtente(utente) {
    if (sessione?.ruolo !== 'admin') throw new Error('Solo l\'amministratore può rimuovere utenti.');
    if (utente === sessione.utente) throw new Error('Non puoi rimuovere te stesso.');
    const dati = structuredClone(chiavi);
    delete dati.utenti[utente];
    await salva(sessione.token, dati, 'utente ' + utente + ' rimosso');
  }
  async function cambiaPassword(vecchia, nuova) {
    let raw; try { raw = await masterRawCorrente(vecchia); } catch (e) { throw new Error('La password attuale non è corretta.'); }
    const dati = structuredClone(chiavi);
    dati.utenti[sessione.utente] = { ruolo: sessione.ruolo, ...(await wrapFor(nuova, raw)) };
    await salva(sessione.token, dati, 'password cambiata per ' + sessione.utente);
    if (await Ricorda.leggi()) await Ricorda.salva(sessione.utente, raw);
  }
  async function cambiaToken(nuovoToken) {
    if (sessione?.ruolo !== 'admin') throw new Error('Solo l\'amministratore può cambiare il token.');
    await gh(nuovoToken, `/repos/${REPO.owner}/${REPO.repo}`);
    const dati = structuredClone(chiavi);
    dati.tok = await enc(sessione.master, te.encode(nuovoToken));
    await salva(nuovoToken, dati, 'token GitHub aggiornato');
    sessione.token = nuovoToken;
  }
  const utenti = () => Object.entries(chiavi?.utenti || {}).map(([nome, u]) => ({ nome, ruolo: u.ruolo }));

  return { carica, esiste, primoAvvio, accedi, riprendi, esci, recupera,
    aggiungiUtente, rimuoviUtente, cambiaPassword, cambiaToken, utenti,
    get sessione() { return sessione; }, REPO };
})();

/* "Resta collegato su questo dispositivo": la chiave madre viene cifrata con una chiave
 * NON esportabile del browser (CryptoKey in IndexedDB). Nessun dato leggibile resta sul disco. */
const Ricorda = (() => {
  const DB = 'opticad', ST = 'sessione';
  const db = () => new Promise((ok, ko) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
  // ogni operazione ha un limite di 2 secondi: se il browser blocca IndexedDB
  // (es. navigazione privata) non restiamo appesi, semplicemente non si "resta collegati"
  const tx = (mode, fn) => Promise.race([
    (async () => { const d = await db(); return new Promise((ok, ko) => {
      const t = d.transaction(ST, mode); const r = fn(t.objectStore(ST));
      t.oncomplete = () => ok(r?.result); t.onerror = () => ko(t.error); }); })(),
    new Promise((_, ko) => setTimeout(() => ko(new Error('IndexedDB non risponde')), 2000))
  ]);
  return {
    async salva(utente, raw) {
      const chiave = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chiave, raw);
      try { await tx('readwrite', s => s.put({ utente, chiave, iv, ct }, 'attuale')); } catch (e) {}
    },
    async leggi() { try { return await tx('readonly', s => s.get('attuale')); } catch (e) { return null; } },
    async cancella() { try { await tx('readwrite', s => s.delete('attuale')); } catch (e) {} }
  };
})();
