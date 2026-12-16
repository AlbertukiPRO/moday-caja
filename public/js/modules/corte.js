/* ========================================================================
   MÓDULO 4: CORTE DE CAJA (`Corte`)
   ======================================================================== */
const Corte = {
  calcStats() {
    const openSales = Store.ventas.filter(v => !v.enCorte);
    const cashSales = openSales.filter(v => v.metodoPago === 'Efectivo').reduce((s, v) => s + v.total, 0);
    const cardSales = openSales.filter(v => v.metodoPago !== 'Efectivo').reduce((s, v) => s + v.total, 0);
    const fund = parseFloat(document.getElementById('corte-initial-fund')?.value || '500') || 0;
    const expected = fund + cashSales;
    return { openSales, cashSales, cardSales, totalSales: cashSales + cardSales, fund, expected };
  },

  render() {
    const st = this.calcStats();
    document.getElementById('corte-open-tickets-badge').textContent = `${st.openSales.length} tickets`;

    document.getElementById('corte-summary-pills').innerHTML = `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.65rem;" class="tabular-nums">
        <div>
          <span style="font-size:0.74rem; color:var(--text-secondary);">Ventas Efectivo</span>
          <div style="font-weight:800; font-size:1.08rem;">${UI.money(st.cashSales)}</div>
        </div>
        <div>
          <span style="font-size:0.74rem; color:var(--text-secondary);">Tarjeta / Transf.</span>
          <div style="font-weight:800; font-size:1.08rem;">${UI.money(st.cardSales)}</div>
        </div>
        <div style="grid-column: 1 / -1; padding-top:0.55rem; border-top:1px solid #CBD5E1; display:flex; justify-content:space-between; align-items:baseline;">
          <span style="font-weight:700; font-size:0.86rem;">Efectivo Esperado en Cajón:</span>
          <strong style="font-size:1.45rem; color:var(--blue-primary);">${UI.money(st.expected)}</strong>
        </div>
      </div>
    `;

    const tList = document.getElementById('corte-tickets-list');
    tList.innerHTML = st.openSales.length === 0
      ? `<div style="padding:1.2rem 0; color:var(--text-muted); font-size:0.84rem;">No hay tickets pendientes en este turno.</div>`
      : [...st.openSales].reverse().map(v => `
          <div style="display:flex; justify-content:space-between; align-items:center; padding:0.65rem 0; border-bottom:1px solid var(--border-light);" class="tabular-nums">
            <div>
              <strong style="font-size:0.86rem;">${v.folio}</strong>
              <span class="shoppy-badge badge-category" style="margin-left:4px;">${v.metodoPago}</span>
              <div style="font-size:0.72rem; color:var(--text-muted);">${new Date(v.fecha).toLocaleString('es-MX')}</div>
            </div>
            <div style="display:flex; align-items:center; gap:0.5rem;">
              <strong>${UI.money(v.total)}</strong>
              <button class="btn-pill btn-white" style="padding:0.28rem 0.6rem; font-size:0.75rem;" onclick="Corte.reprint('${v.folio}')">
                <i class="ph-bold ph-printer"></i>
              </button>
            </div>
          </div>
        `).join('');

    const hList = document.getElementById('corte-history-list');
    hList.innerHTML = Store.cortes.length === 0
      ? `<div style="padding:1rem 0; color:var(--text-muted); font-size:0.84rem;">Sin cortes previos.</div>`
      : [...Store.cortes].reverse().map(c => `
          <div style="display:flex; justify-content:space-between; align-items:center; padding:0.65rem 0; border-bottom:1px solid var(--border-light);" class="tabular-nums">
            <div>
              <strong style="font-size:0.85rem;">${c.folioCorte}</strong>
              <div style="font-size:0.72rem; color:var(--text-muted);">${new Date(c.fecha).toLocaleString('es-MX')} • ${c.ticketsCerrados} tickets</div>
            </div>
            <div style="text-align:right;">
              <div style="font-weight:800; font-size:0.86rem;">${UI.money(c.efectivoContado)}</div>
              <small style="color:${Math.abs(c.diferencia) < 0.01 ? 'var(--emerald-vivid)' : 'var(--red-accent)'}">
                Dif: ${UI.money(c.diferencia)}
              </small>
            </div>
          </div>
        `).join('');

    this.recalc();
  },

  reprint(folio) {
    const v = Store.ventas.find(x => x.folio === folio);
    if (v) ThermalPrinter.printSale(v);
  },

  recalc() {
    const st = this.calcStats();
    const raw = document.getElementById('corte-counted-cash')?.value;
    const banner = document.getElementById('corte-difference-banner');
    if (!banner) return;

    if (raw === '' || isNaN(parseFloat(raw))) {
      banner.classList.remove('missing');
      banner.innerHTML = `<span style="font-size:0.8rem; font-weight:700;">Ingresa efectivo contado</span><strong>Esperado: ${UI.money(st.expected)}</strong>`;
      return;
    }

    const counted = parseFloat(raw);
    const diff = counted - st.expected;
    if (Math.abs(diff) < 0.01) {
      banner.classList.remove('missing');
      banner.innerHTML = `<span>✔ Cuadre exacto de caja</span><strong>$0.00</strong>`;
    } else if (diff > 0) {
      banner.classList.remove('missing');
      banner.innerHTML = `<span>▲ Sobrante en gaveta</span><strong>+${UI.money(diff)}</strong>`;
    } else {
      banner.classList.add('missing');
      banner.innerHTML = `<span>▼ Faltante en gaveta</span><strong>${UI.money(diff)}</strong>`;
    }
  },

  async submitCorte() {
    const st = this.calcStats();
    const raw = document.getElementById('corte-counted-cash').value;
    const counted = raw === '' ? st.expected : parseFloat(raw);
    const notas = document.getElementById('corte-cashier-note').value.trim() || 'Turno General';

    const corteObj = {
      folioCorte: `CORTE-${101 + Store.cortes.length}`,
      fecha: new Date().toISOString(),
      notas,
      ticketsCerrados: st.openSales.length,
      fondoInicial: st.fund,
      ventasEfectivo: st.cashSales,
      ventasTarjeta: st.cardSales,
      totalVentas: st.totalSales,
      efectivoEsperado: st.expected,
      efectivoContado: counted,
      diferencia: counted - st.expected
    };

    Store.ventas.forEach(v => { v.enCorte = true; });
    Store.cortes.push(corteObj);

    await StorageAPI.sync('ventas', 'PUT_ALL', Store.ventas);
    await StorageAPI.sync('cortes', 'POST', corteObj);

    document.getElementById('corte-counted-cash').value = '';
    this.render();
    App.renderKpiStrip();
    ThermalPrinter.printCorte(corteObj);
    UI.toast(`Corte ${corteObj.folioCorte} registrado en cortes.json`);
  }
};
