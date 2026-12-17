/* ========================================================================
   MÓDULO 3: INVENTARIO > PROVEEDORES (PREDICCIÓN DE COMPRA + RECEPCIÓN)
   ======================================================================== */
const Suppliers = {
  daysLabels: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],

  computeVisitSchedule(dias = []) {
    const today = new Date().getDay();
    if (!dias.length) return { daysText: 'Bajo pedido', nextText: 'Sin ruta fija', minDiff: 7, coverageDays: 7, isSoon: false };

    const sorted = [...dias].sort((a, b) => a - b);
    let minDiff = 8;
    sorted.forEach(d => {
      const diff = (d - today + 7) % 7;
      if (diff < minDiff) minDiff = diff;
    });

    const coverageDays = minDiff === 0 ? 4 : (minDiff + 4);
    const nextText = minDiff === 0 ? '¡Visita Hoy!' : minDiff === 1 ? 'Visita Mañana' : `En ${minDiff} días`;
    return {
      daysText: sorted.map(d => this.daysLabels[d]).join(', '),
      nextText,
      minDiff,
      coverageDays,
      isSoon: minDiff <= 1
    };
  },

  buildPredictions(windowDays = 7) {
    const since = Date.now() - windowDays * 86400000;
    const recentSales = Store.ventas.filter(v => new Date(v.fecha).getTime() >= since);
    const soldMap = {};
    recentSales.forEach(v => {
      (v.items || []).forEach(it => {
        soldMap[it.id] = (soldMap[it.id] || 0) + Number(it.cantidad);
      });
    });

    let globalItemsToBuy = 0;
    let globalBudget = 0;

    const reports = Store.proveedores.map(sup => {
      const sched = this.computeVisitSchedule(sup.diasVisita);
      const prods = Store.productos.filter(p => p.proveedorId === sup.id || p.proveedorNombre === sup.nombre).map(p => {
        const soldQty = soldMap[p.id] || 0;
        const avgDaily = soldQty / windowDays;
        const targetStock = Math.max(p.stockMin || 6, Math.ceil(avgDaily * sched.coverageDays) + 4);
        const suggestedQty = Math.max(0, targetStock - p.stock);
        const estCost = suggestedQty * p.costo;
        if (suggestedQty > 0) {
          globalItemsToBuy++;
          globalBudget += estCost;
        }
        return { ...p, soldQty, avgDaily, suggestedQty, estCost };
      });

      return {
        sup,
        sched,
        prods,
        itemsToBuyCount: prods.filter(x => x.suggestedQty > 0).length,
        estOrderTotal: prods.reduce((s, x) => s + x.estCost, 0)
      };
    });

    return { reports, globalItemsToBuy, globalBudget };
  },

  refreshBadge() {
    const { globalItemsToBuy } = this.buildPredictions(7);
    const b = document.getElementById('sidebar-restock-badge');
    if (b) b.textContent = globalItemsToBuy;
  },

  render() {
    const winDays = parseInt(document.getElementById('sup-window-select')?.value || '7', 10);
    const { reports, globalItemsToBuy, globalBudget } = this.buildPredictions(winDays);

    const badge = document.getElementById('sidebar-restock-badge');
    if (badge) badge.textContent = globalItemsToBuy;
    const budgetEl = document.getElementById('sup-total-budget-badge');
    if (budgetEl) budgetEl.textContent = `Inversión sugerida: ${UI.money(globalBudget)}`;

    const sorted = [...reports].sort((a, b) => b.itemsToBuyCount - a.itemsToBuyCount || a.sched.minDiff - b.sched.minDiff);

    document.getElementById('suppliers-overview-tbody').innerHTML = sorted.map(r => `
      <tr class="tabular-nums">
        <td>
          <div style="font-weight:800; color:var(--text-primary);">${r.sup.nombre}</div>
          <div style="font-size:0.74rem; color:var(--text-muted);">${r.sup.contacto || 'Sin contacto'}</div>
        </td>
        <td><span class="shoppy-badge badge-category">${r.sched.daysText}</span></td>
        <td>
          <span class="shoppy-badge ${r.sched.isSoon ? 'badge-bestseller' : 'badge-mint'}">
            ${r.sched.nextText}
          </span>
        </td>
        <td>
          ${r.itemsToBuyCount > 0
            ? `<strong style="color:var(--orange-accent);">${r.itemsToBuyCount} productos por pedir</strong>`
            : `<span style="color:var(--emerald-vivid); font-weight:600;">Abastecido</span>`}
        </td>
        <td style="font-weight:800;">${UI.money(r.estOrderTotal)}</td>
        <td style="text-align:right;">
          ${r.itemsToBuyCount > 0 ? `
            <div style="display:inline-flex; gap:0.4rem;">
              <button class="btn-pill btn-mint" style="padding:0.4rem 0.85rem; font-size:0.78rem;" onclick="Suppliers.receiveStock('${r.sup.id}')">
                <i class="ph-bold ph-package"></i> Recibir Mercancía
              </button>
              <button class="btn-pill btn-white" style="padding:0.4rem 0.75rem; font-size:0.78rem;" onclick="Suppliers.printOrder('${r.sup.id}')">
                <i class="ph-bold ph-printer"></i> Orden
              </button>
            </div>
          ` : `<span style="font-size:0.76rem; color:var(--text-muted);">Sin faltantes</span>`}
        </td>
      </tr>
    `).join('');

    const cardsWithProds = sorted.filter(r => r.prods.length > 0);
    document.getElementById('suppliers-detailed-cards').innerHTML = cardsWithProds.length === 0
      ? `<div class="surface-card" style="padding:1.8rem; text-align:center; color:var(--text-muted); font-size:0.86rem;">Agrega productos al inventario para ver aquí el desglose de compra sugerida por proveedor.</div>`
      : cardsWithProds.map(r => `
        <div class="sellerbod-table-card" style="margin-bottom:0;">
          <div style="padding:1rem 1.25rem; border-bottom:1px solid var(--border-light); display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.5rem;">
            <div>
              <strong style="font-size:0.98rem;">${r.sup.nombre}</strong>
              <span style="font-size:0.78rem; color:var(--text-muted); margin-left:0.5rem;">(${r.sched.nextText} • Ventana ${winDays} días)</span>
            </div>
            ${r.itemsToBuyCount > 0 ? `
              <button class="btn-pill btn-black" style="padding:0.4rem 0.9rem; font-size:0.78rem;" onclick="Suppliers.printOrder('${r.sup.id}')">
                <i class="ph-bold ph-receipt"></i> Imprimir Orden de Compra (${UI.money(r.estOrderTotal)})
              </button>` : ''}
          </div>
          <div style="overflow-x:auto;">
            <table class="sellerbod-table tabular-nums">
              <thead>
                <tr>
                  <th>Artículo</th>
                  <th>Stock Actual</th>
                  <th>Vendidos (${winDays}d)</th>
                  <th>Velocidad Diaria</th>
                  <th>Cantidad Sugerida Compra</th>
                  <th>Subtotal Costo</th>
                </tr>
              </thead>
              <tbody>
                ${r.prods.map(p => `
                  <tr>
                    <td>
                      <div style="display:flex; align-items:center; gap:0.6rem; font-weight:700;">
                        ${Inventory.renderThumbMini(p.imagen)}
                        <span>${p.nombre}</span>
                      </div>
                    </td>
                    <td style="font-weight:700; color:${p.stock <= (p.stockMin || 6) ? 'var(--red-accent)' : 'inherit'}">${p.stock} uds</td>
                    <td>${p.soldQty} uds</td>
                    <td>${p.avgDaily.toFixed(2)} / día</td>
                    <td>
                      ${p.suggestedQty > 0
                        ? `<span class="shoppy-badge badge-bestseller">Comprar ${p.suggestedQty} uds</span>`
                        : `<span class="shoppy-badge badge-mint">Stock Suficiente</span>`}
                    </td>
                    <td style="font-weight:700;">${p.suggestedQty > 0 ? UI.money(p.estCost) : '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `).join('');
  },

  async receiveStock(supId) {
    const winDays = parseInt(document.getElementById('sup-window-select')?.value || '7', 10);
    const { reports } = this.buildPredictions(winDays);
    const rep = reports.find(r => r.sup.id === supId);
    if (!rep) return;

    let addedTotal = 0;
    rep.prods.forEach(item => {
      if (item.suggestedQty > 0) {
        const target = Store.productos.find(p => p.id === item.id);
        if (target) {
          target.stock += item.suggestedQty;
          addedTotal += item.suggestedQty;
        }
      }
    });

    await StorageAPI.sync('productos', 'PUT_ALL', Store.productos);
    this.render();
    POS.renderCatalog();
    Inventory.render();
    App.renderKpiStrip();
    UI.toast(`Mercancía recibida de ${rep.sup.nombre} (+${addedTotal} uds sincronizadas)`);
  },

  printOrder(supId) {
    const winDays = parseInt(document.getElementById('sup-window-select')?.value || '7', 10);
    const { reports } = this.buildPredictions(winDays);
    const rep = reports.find(r => r.sup.id === supId);
    if (rep) ThermalPrinter.printPurchaseOrder(rep);
  },

  openNewSupplierModal() {
    document.getElementById('s-form-name').value = '';
    document.getElementById('s-form-contact').value = '';
    document.getElementById('modal-supplier-form').classList.add('open');
  },

  async saveNewSupplier(e) {
    e.preventDefault();
    const nombre = document.getElementById('s-form-name').value.trim();
    const contacto = document.getElementById('s-form-contact').value.trim();
    const diasVisita = Array.from(document.querySelectorAll('input[name="s-day-chk"]:checked')).map(c => parseInt(c.value, 10));
    const nuevo = { id: 'sup-' + Date.now(), nombre, contacto, diasVisita };
    await StorageAPI.sync('proveedores', 'POST', nuevo);
    Store.proveedores = await StorageAPI.sync('proveedores', 'GET');
    document.getElementById('modal-supplier-form').classList.remove('open');
    this.render();
    UI.toast(`Proveedor ${nombre} guardado en servidor`);
  }
};