/* ========================================================================
   IMPRESORA TÉRMICA POS 58MM / 80MM (`ThermalPrinter`)
   ======================================================================== */
const ThermalPrinter = {
  printSale(v) {
    document.getElementById('printable-ticket-box').innerHTML = `
      <div class="t-center">
        <div style="font-size:15px; font-weight:700;">MONDAY CAJA POS</div>
        <div>monday-caja.com.mx</div>
        <div>${new Date(v.fecha).toLocaleString('es-MX')}</div>
        <div style="font-weight:700; margin-top:3px;">TICKET: ${v.folio}</div>
      </div>
      <div class="t-dash"></div>
      ${v.items.map(i => `
        <div style="margin-bottom:4px;">
          <div style="font-weight:700;">${i.nombre}</div>
          <div class="t-row"><span>${i.cantidad} x ${UI.money(i.precio)}</span><span>${UI.money(i.subtotal)}</span></div>
        </div>
      `).join('')}
      <div class="t-dash"></div>
      <div class="t-bold-row"><span>TOTAL MXN</span><span>${UI.money(v.total)}</span></div>
      <div class="t-row"><span>Pago (${v.metodoPago}):</span><span>${UI.money(v.recibido)}</span></div>
      <div class="t-row" style="font-weight:700;"><span>CAMBIO:</span><span>${UI.money(v.cambio)}</span></div>
      <div class="t-dash"></div>
      <div class="t-center">¡Gracias por su compra!</div>
    `;
    document.getElementById('modal-thermal-ticket').classList.add('open');
  },

  printCorte(c) {
    document.getElementById('printable-ticket-box').innerHTML = `
      <div class="t-center">
        <div style="font-size:15px; font-weight:700;">TIRILLA CORTE Z</div>
        <div>MONDAY CAJA POS</div>
        <div>${new Date(c.fecha).toLocaleString('es-MX')}</div>
        <div style="font-weight:700;">${c.folioCorte}</div>
        <div>${c.notas}</div>
      </div>
      <div class="t-dash"></div>
      <div class="t-row"><span>Tickets Cerrados:</span><span>${c.ticketsCerrados}</span></div>
      <div class="t-row"><span>Fondo Inicial:</span><span>${UI.money(c.fondoInicial)}</span></div>
      <div class="t-row"><span>Ventas Efectivo:</span><span>${UI.money(c.ventasEfectivo)}</span></div>
      <div class="t-row"><span>Ventas Tarjeta:</span><span>${UI.money(c.ventasTarjeta)}</span></div>
      <div class="t-dash"></div>
      <div class="t-row" style="font-weight:700;"><span>Esperado Cajón:</span><span>${UI.money(c.efectivoEsperado)}</span></div>
      <div class="t-row" style="font-weight:700;"><span>Contado Físico:</span><span>${UI.money(c.efectivoContado)}</span></div>
      <div class="t-bold-row"><span>DIFERENCIA:</span><span>${UI.money(c.diferencia)}</span></div>
      <div class="t-dash"></div>
      <div class="t-center" style="margin-top:14px;">_______________________<br/>Firma Responsable</div>
    `;
    document.getElementById('modal-thermal-ticket').classList.add('open');
  },

  printPurchaseOrder(rep) {
    const items = rep.prods.filter(p => p.suggestedQty > 0);
    document.getElementById('printable-ticket-box').innerHTML = `
      <div class="t-center">
        <div style="font-size:15px; font-weight:700;">ORDEN DE REABASTO</div>
        <div>MONDAY CAJA • PROVEEDORES</div>
        <div>${new Date().toLocaleString('es-MX')}</div>
        <div style="font-weight:700; margin-top:4px;">${rep.sup.nombre}</div>
        <div>${rep.sched.nextText}</div>
      </div>
      <div class="t-dash"></div>
      ${items.map(p => `
        <div style="margin-bottom:4px;">
          <div style="font-weight:700;">${p.nombre}</div>
          <div class="t-row"><span>Pedir: ${p.suggestedQty} uds (Stock:${p.stock})</span><span>${UI.money(p.estCost)}</span></div>
        </div>
      `).join('')}
      <div class="t-dash"></div>
      <div class="t-bold-row"><span>INVERSIÓN EST.</span><span>${UI.money(rep.estOrderTotal)}</span></div>
    `;
    document.getElementById('modal-thermal-ticket').classList.add('open');
  },

  close() {
    document.getElementById('modal-thermal-ticket').classList.remove('open');
  }
};
