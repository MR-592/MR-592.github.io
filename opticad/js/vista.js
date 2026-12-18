/* optiCAD – area di disegno: griglia, spostamento e zoom (mouse, rotellina, dita).
 * Coordinate del disegno in mm, asse Y verso l'alto come nei CAD. */
const Vista = (() => {
  let cv, ctx, dpr = 1;
  let scala = 0.5;          // pixel per mm
  let ox = 0, oy = 0;       // posizione (px) dell'origine sullo schermo
  let unita = 'mm';
  const fattore = { mm: 1, cm: 10, m: 1000 };
  const disegni = [];       // funzioni di disegno aggiunte nei passi successivi
  let alMovimento = () => {}, alZoom = () => {};

  const aSchermo = (x, y) => [ox + x * scala, oy - y * scala];
  const aMondo = (px, py) => [(px - ox) / scala, (oy - py) / scala];

  function dimensiona() {
    dpr = window.devicePixelRatio || 1;
    const r = cv.getBoundingClientRect();
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    disegna();
  }
  function passoGriglia() {
    // passo "tondo" (1, 2, 5 × 10^n mm) che sullo schermo valga almeno ~25 px
    const min = 25 / scala; const p = Math.pow(10, Math.floor(Math.log10(min)));
    return [1, 2, 5, 10].map(k => k * p).find(v => v >= min);
  }
  function disegna() {
    const w = cv.width / dpr, h = cv.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    const g = passoGriglia();
    const [x0, y1] = aMondo(0, 0), [x1, y0] = aMondo(w, h);
    for (const [passo, col] of [[g, '#f0f1f4'], [g * 5, '#e2e4e9']]) {
      ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = Math.ceil(x0 / passo) * passo; x <= x1; x += passo) { const px = Math.round(aSchermo(x, 0)[0]) + .5; ctx.moveTo(px, 0); ctx.lineTo(px, h); }
      for (let y = Math.ceil(y0 / passo) * passo; y <= y1; y += passo) { const py = Math.round(aSchermo(0, y)[1]) + .5; ctx.moveTo(0, py); ctx.lineTo(w, py); }
      ctx.stroke();
    }
    // assi dell'origine
    const [axp, ayp] = aSchermo(0, 0);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#D7141A88'; ctx.beginPath(); ctx.moveTo(axp, ayp); ctx.lineTo(axp + 40, ayp); ctx.stroke();
    ctx.strokeStyle = '#2a9d3b88'; ctx.beginPath(); ctx.moveTo(axp, ayp); ctx.lineTo(axp, ayp - 40); ctx.stroke();
    for (const f of disegni) f(ctx, { aSchermo, aMondo, scala, w, h });
  }

  function zoomIn(px, py, k) {
    const nuova = Math.min(200, Math.max(0.0005, scala * k));
    const [mx, my] = aMondo(px, py);
    scala = nuova; ox = px - mx * scala; oy = py + my * scala;
    alZoom(scala); disegna();
  }
  function tutto(box) {
    const r = cv.getBoundingClientRect();
    const b = box || { x0: -100, y0: -100, x1: 1000, y1: 700 };
    const m = 40;
    scala = Math.min((r.width - 2 * m) / (b.x1 - b.x0), (r.height - 2 * m) / (b.y1 - b.y0));
    ox = m + (r.width - 2 * m - (b.x1 - b.x0) * scala) / 2 - b.x0 * scala;
    oy = r.height - m - (r.height - 2 * m - (b.y1 - b.y0) * scala) / 2 + b.y0 * scala;
    alZoom(scala); disegna();
  }

  function init(canvas, opt = {}) {
    cv = canvas; ctx = cv.getContext('2d');
    alMovimento = opt.alMovimento || alMovimento; alZoom = opt.alZoom || alZoom;
    new ResizeObserver(dimensiona).observe(cv);
    const punti = new Map(); let pinch = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); punti.set(e.pointerId, pos(e)); pinch = null; });
    cv.addEventListener('pointermove', e => {
      const p = pos(e); alMovimento(...aMondo(...p));
      if (!punti.has(e.pointerId)) return;
      const prima = punti.get(e.pointerId); punti.set(e.pointerId, p);
      if (punti.size === 1) { ox += p[0] - prima[0]; oy += p[1] - prima[1]; disegna(); }
      else if (punti.size === 2) {
        const [a, b] = [...punti.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (pinch) { ox += c[0] - pinch.c[0]; oy += c[1] - pinch.c[1]; zoomIn(c[0], c[1], d / pinch.d); }
        pinch = { d, c };
      }
    });
    const su = e => { punti.delete(e.pointerId); pinch = null; };
    cv.addEventListener('pointerup', su); cv.addEventListener('pointercancel', su);
    cv.addEventListener('wheel', e => { e.preventDefault(); const p = pos(e); zoomIn(p[0], p[1], Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    cv.addEventListener('dblclick', () => tutto());
    requestAnimationFrame(() => { dimensiona(); tutto(); });
  }

  return {
    init, tutto, disegna,
    aggiungi: f => { disegni.push(f); disegna(); },
    get scala() { return scala; },
    set unita(u) { unita = u; }, get unita() { return unita; },
    formatta: v => (v / fattore[unita]).toLocaleString('it-IT', { minimumFractionDigits: unita === 'mm' ? 1 : 2, maximumFractionDigits: unita === 'mm' ? 1 : 3 })
  };
})();
