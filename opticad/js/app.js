/* optiCAD – avvio, schermate di accesso, menu utente, barra strumenti */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VERSIONE = '0.1.0';

  /* ---------- avvisi ---------- */
  let tAvviso;
  function avviso(testo, ms = 3500) {
    const a = $('#avviso'); a.textContent = testo; a.hidden = false;
    clearTimeout(tAvviso); tAvviso = setTimeout(() => a.hidden = true, ms);
  }

  /* ---------- ACCESSO ---------- */
  const corpo = $('#accCorpo'), errore = $('#accErr'), form = $('#fAccesso');
  let modo = 'login', alInvio = null;
  function mostraErrore(e) { errore.textContent = e ? (e.message || e) : ''; errore.hidden = !e; }
  function attesa(on, testo) {
    form.querySelectorAll('button,input').forEach(el => el.disabled = on);
    const b = form.querySelector('button[type=submit]');
    if (b) { if (on) { b.dataset.t = b.textContent; b.textContent = testo || 'Attendere…'; } else if (b.dataset.t) b.textContent = b.dataset.t; }
  }
  form.addEventListener('submit', async e => {
    e.preventDefault(); mostraErrore(null);
    if (!alInvio) return;
    try { await alInvio(new FormData(form)); } catch (err) { attesa(false); mostraErrore(err); }
  });
  form.addEventListener('click', e => { const b = e.target.closest('[data-vai]'); if (b) { e.preventDefault(); schermata(b.dataset.vai); } });

  const SPIEGA_TOKEN = `<div class="mtip">Serve un <b>token GitHub</b> (fine-grained) con permesso
    <i>Contents: Read and write</i> sul repository <b>MR-592.github.io</b>.<br>
    Crealo su github.com → Settings → Developer settings → Personal access tokens.
    Viene salvato <b>cifrato</b>: senza una password valida nessuno può leggerlo.</div>`;

  function schermata(m) {
    modo = m; mostraErrore(null);
    if (m === 'login') {
      corpo.innerHTML = `<h2>Accedi</h2>
        <label>Utente<input type="text" name="u" autocomplete="username" autocapitalize="off" required></label>
        <label>Password<input type="password" name="p" autocomplete="current-password" required></label>
        <label class="chk"><input type="checkbox" name="r" checked> Resta collegato su questo dispositivo</label>
        <button class="btn r piena" type="submit">Entra</button>
        <button class="link" data-vai="recupero">Password dimenticata? (amministratore)</button>`;
      alInvio = async f => {
        attesa(true, 'Controllo…');
        await Auth.accedi(f.get('u').trim(), f.get('p'), !!f.get('r'));
        entra();
      };
    } else if (m === 'primo') {
      corpo.innerHTML = `<h2>Primo avvio</h2>
        <p>Crea l'amministratore di optiCAD. Gli utenti sono <b>separati</b> da quelli di optiLine.</p>
        <label>Nome amministratore<input type="text" name="u" value="admin" autocapitalize="off" required></label>
        <div class="riga"><label>Password<input type="password" name="p" autocomplete="new-password" required></label>
        <label>Ripeti<input type="password" name="p2" autocomplete="new-password" required></label></div>
        <label>Token GitHub<input type="password" name="t" autocomplete="off" required></label>
        ${SPIEGA_TOKEN}
        <button class="btn r piena" type="submit">Crea e accedi</button>`;
      alInvio = async f => {
        const u = f.get('u').trim(), p = f.get('p');
        if (!/^[a-zA-Z0-9._-]{2,30}$/.test(u)) throw new Error('Nome: 2–30 caratteri, solo lettere, numeri, punto, trattino.');
        if (p.length < 8) throw new Error('La password deve avere almeno 8 caratteri.');
        if (p !== f.get('p2')) throw new Error('Le due password non coincidono.');
        attesa(true, 'Creo le chiavi…');
        const codice = await Auth.primoAvvio(u, p, f.get('t').trim());
        mostraCodice(codice);
      };
    } else if (m === 'recupero') {
      corpo.innerHTML = `<h2>Recupero amministratore</h2>
        <p>Inserisci il codice di recupero ricevuto al primo avvio e scegli una nuova password.</p>
        <label>Codice di recupero<input type="text" name="c" autocapitalize="characters" autocomplete="off" required></label>
        <div class="riga"><label>Nuova password<input type="password" name="p" autocomplete="new-password" required></label>
        <label>Ripeti<input type="password" name="p2" autocomplete="new-password" required></label></div>
        <button class="btn r piena" type="submit">Reimposta password</button>
        <button class="link" data-vai="login">← Torna all'accesso</button>`;
      alInvio = async f => {
        if (f.get('p').length < 8) throw new Error('La password deve avere almeno 8 caratteri.');
        if (f.get('p') !== f.get('p2')) throw new Error('Le due password non coincidono.');
        attesa(true, 'Controllo…');
        const admin = await Auth.recupera(f.get('c'), f.get('p'));
        avviso('Password reimpostata per ' + admin + '. Ora puoi accedere.');
        schermata('login'); form.u.value = admin;
      };
    } else if (m === 'offline') {
      corpo.innerHTML = `<h2>Non riesco a collegarmi</h2>
        <p>Per il primo accesso serve internet. Controlla la connessione e riprova.</p>
        <button class="btn r piena" type="submit">Riprova</button>`;
      alInvio = async () => avvio();
    }
    const primo = form.querySelector('input'); if (primo) setTimeout(() => primo.focus(), 50);
  }
  function mostraCodice(codice) {
    corpo.innerHTML = `<h2>Codice di recupero</h2>
      <p>Scrivilo su carta e conservalo. Serve <b>solo</b> se dimentichi la password dell'amministratore.
      Non verrà mostrato di nuovo.</p>
      <div class="codice">${esc(codice)}</div>
      <label class="chk"><input type="checkbox" name="ok" required> L'ho scritto e conservato</label>
      <button class="btn r piena" type="submit">Continua</button>`;
    alInvio = async f => { if (!f.get('ok')) throw new Error('Spunta la casella per confermare.'); entra(); };
  }

  function entra() {
    const s = Auth.sessione;
    document.body.classList.remove('nologin');
    document.body.classList.toggle('admin', s.ruolo === 'admin');
    $('#nomeUtente').textContent = s.utente;
    $('#avatar').textContent = s.utente[0];
    Vista.tutto();
  }

  /* ---------- MENU UTENTE ---------- */
  const menu = $('#menuUtente');
  $('#bUtente').addEventListener('click', e => { e.stopPropagation(); menu.hidden = !menu.hidden; });
  document.addEventListener('click', () => menu.hidden = true);
  menu.addEventListener('click', e => {
    const a = e.target.closest('[data-act]')?.dataset.act; if (!a) return;
    menu.hidden = true;
    ({ cambiaPwd: dlgPassword, utenti: dlgUtenti, token: dlgToken, esci })[a]();
  });
  async function esci() {
    await Auth.esci();
    document.body.classList.add('nologin'); document.body.classList.remove('admin');
    schermata('login');
  }

  /* ---------- FINESTRE ---------- */
  const dlg = $('#dlg'), dForm = $('#dlgForm');
  function finestra(html, alConferma) {
    dForm.innerHTML = html + `<p class="err" hidden></p>`;
    dForm.onsubmit = async e => {
      if (e.submitter?.value === 'annulla') return;
      e.preventDefault();
      const err = dForm.querySelector('.err'); err.hidden = true;
      const b = e.submitter; const t = b.textContent; b.disabled = true; b.textContent = 'Salvo…';
      try { await alConferma(new FormData(dForm), e.submitter); dlg.close(); }
      catch (x) { err.textContent = x.message || x; err.hidden = false; }
      finally { b.disabled = false; b.textContent = t; }
    };
    dlg.showModal();
    dForm.querySelector('input')?.focus();
  }
  const bottoni = (ok = 'Salva') => `<div class="riga"><button class="btn" value="annulla" formnovalidate>Annulla</button><button class="btn r" value="ok">${ok}</button></div>`;

  function dlgPassword() {
    finestra(`<h2>Cambia password</h2>
      <label>Password attuale<input type="password" name="v" autocomplete="current-password" required></label>
      <label>Nuova password<input type="password" name="n" autocomplete="new-password" required></label>
      <label>Ripeti nuova password<input type="password" name="n2" autocomplete="new-password" required></label>
      ${bottoni()}`, async f => {
      if (f.get('n').length < 8) throw new Error('Almeno 8 caratteri.');
      if (f.get('n') !== f.get('n2')) throw new Error('Le due password non coincidono.');
      await Auth.cambiaPassword(f.get('v'), f.get('n'));
      avviso('Password cambiata.');
    });
  }
  function dlgUtenti() {
    const lista = Auth.utenti().map(u => `<div class="lay"><span><b>${esc(u.nome)}</b> · ${u.ruolo}</span>${
      u.nome === Auth.sessione.utente ? '<small>(tu)</small>' : `<button type="button" data-rimuovi="${esc(u.nome)}">Rimuovi</button>`}</div>`).join('');
    finestra(`<h2>Gestione utenti</h2>
      <div class="ulist">${lista}</div>
      <h2 style="font-size:15px;margin-top:6px">Nuovo utente (o nuova password)</h2>
      <div class="riga"><label>Nome<input type="text" name="u" autocapitalize="off" required></label>
      <label>Ruolo<select name="r" class="lay sel"><option value="utente">Utente</option><option value="admin">Amministratore</option></select></label></div>
      <label>Password per il nuovo utente<input type="password" name="p" autocomplete="new-password" required></label>
      <label>La TUA password (per conferma)<input type="password" name="mia" autocomplete="current-password" required></label>
      ${bottoni('Aggiungi')}`, async f => {
      if (f.get('p').length < 8) throw new Error('La password deve avere almeno 8 caratteri.');
      await Auth.aggiungiUtente(f.get('mia'), f.get('u').trim(), f.get('p'), f.get('r'));
      avviso('Utente ' + f.get('u').trim() + ' salvato.');
    });
    dForm.querySelectorAll('[data-rimuovi]').forEach(b => b.addEventListener('click', async () => {
      const n = b.dataset.rimuovi;
      if (!confirm('Rimuovere l\'utente ' + n + '?')) return;
      try { await Auth.rimuoviUtente(n); avviso('Utente ' + n + ' rimosso.'); dlg.close(); dlgUtenti(); }
      catch (x) { avviso(x.message); }
    }));
  }
  function dlgToken() {
    finestra(`<h2>Collega GitHub</h2>
      <p>Inserisci un nuovo token quando quello attuale scade.</p>
      <label>Nuovo token GitHub<input type="password" name="t" autocomplete="off" required></label>
      ${SPIEGA_TOKEN}${bottoni()}`, async f => {
      await Auth.cambiaToken(f.get('t').trim());
      avviso('Token aggiornato.');
    });
  }

  /* ---------- STRUMENTI ---------- */
  const PROSSIMI = {
    apri: 'Aprire DWG e DXF arriva nel Passo 2.',
    distanza: 'Le misure arrivano nel Passo 2.', angolo: 'Le misure arrivano nel Passo 2.', area: 'Le misure arrivano nel Passo 2.',
    livelli: 'I livelli arrivano nel Passo 2.',
    dxf: 'Il salvataggio arriva nel Passo 3.', pdf: 'Il PDF arriva nel Passo 3.', png: 'L\'immagine arriva nel Passo 3.', stampa: 'La stampa arriva nel Passo 3.',
    disegna: 'Il disegno arriva nel Passo 4.'
  };
  $('#tools').addEventListener('click', e => {
    const b = e.target.closest('[data-tool]'); if (!b) return;
    const t = b.dataset.tool;
    if (t === 'tutto') return Vista.tutto();
    if (t === 'sposta') { document.querySelectorAll('.tool').forEach(x => x.classList.toggle('on', x === b)); return; }
    avviso(PROSSIMI[t]);
  });
  $('#topbar').addEventListener('click', e => { const b = e.target.closest('[data-cmd]'); if (b) avviso(PROSSIMI[b.dataset.cmd]); });
  $('#unita').addEventListener('change', e => { Vista.unita = e.target.value; });

  Vista.init($('#cv'), {
    alMovimento: (x, y) => { $('#sx').textContent = Vista.formatta(x); $('#sy').textContent = Vista.formatta(y); },
    alZoom: s => { $('#sz').textContent = Math.round(s * 100).toLocaleString('it-IT') + ' %'; }
  });

  /* ---------- AVVIO ---------- */
  async function avvio() {
    try {
      const c = await Auth.carica();
      if (!c) return schermata('primo');
      if (await Auth.riprendi()) return entra();
      schermata('login');
    } catch (e) {
      schermata('offline'); mostraErrore(e);
    }
  }
  avvio();
  $('#stato').textContent = 'optiCAD ' + VERSIONE + (navigator.onLine ? ' · online' : ' · offline');
  addEventListener('online', () => $('#stato').textContent = 'optiCAD ' + VERSIONE + ' · online');
  addEventListener('offline', () => $('#stato').textContent = 'optiCAD ' + VERSIONE + ' · offline');

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
