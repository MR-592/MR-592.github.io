# optiCAD

App web (PWA) per aprire, misurare ed esportare disegni DWG e DXF. Indirizzo: https://mr-592.github.io/opticad/

## Primo avvio
1. Crea un token GitHub *fine-grained* con permesso **Contents: Read and write** solo sul repository `MR-592.github.io`.
2. Apri l'indirizzo, scegli nome e password dell'amministratore, incolla il token **nell'app** (mai in chat o via mail).
3. Scrivi su carta il **codice di recupero** che compare: serve se dimentichi la password dell'amministratore.

L'app crea `opticad/chiavi.json`: contiene solo dati cifrati. Gli utenti sono separati da quelli di optiLine.

## File
- `index.html`, `app.css` – pagina e grafica (stile optiLine, variante B)
- `js/auth.js` – accesso, utenti, token cifrato
- `js/vista.js` – area di disegno: griglia, spostamento, zoom
- `js/app.js` – avvio, finestre, strumenti
- `sw.js`, `manifest.webmanifest`, `icons/` – installazione e funzionamento offline

## Passi
1. Base, grafica, login ✔
2. Aprire DXF/DWG, livelli, misure
3. Salvare DXF/PDF, immagine, stampa
4. Disegno base
