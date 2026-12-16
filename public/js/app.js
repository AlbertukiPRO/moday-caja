/* ========================================================================
   ORQUESTADOR DE LA APP Y BARRA DE KPIs "SHOPPY"
   ======================================================================== */
const App = {
  async init() {
    StorageAPI.initSeeds();
    Store.productos = await StorageAPI.sync('productos', 'GET');
    Store.diccionario = await StorageAPI.sync('diccionario', 'GET');
    Store.proveedores = await StorageAPI.sync('proveedores', 'GET');
    Store.ventas = await StorageAPI.sync('ventas', 'GET');
    Store.cortes = await StorageAPI.sync('cortes', 'GET');

    document.querySelectorAll('[data-nav]').forEach(btn => {
      btn.addEventListener('click', () => this.navigate(btn.getAttribute('data-nav')));
    });

    this.setupGlobalSearch();
    this.renderKpiStrip();
    POS.renderAll();
    Inventory.render();
    Suppliers.render();
    Corte.render();
    BackendDocs.init();
  },

  navigate(view) {
    document.querySelectorAll('.view-pane').forEach(p => p.classList.remove('active'));
    const target = document.getElementById(`view-${view}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('[data-nav]').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-nav') === view);
    });

    POS.toggleMobileDrawer(false);
    this.renderKpiStrip();
    if (view === 'pos') POS.renderAll();
    if (view === 'inventory') Inventory.render();
    if (view === 'suppliers') Suppliers.render();
    if (view === 'corte') Corte.render();
    if (view === 'backend') BackendDocs.render();
  },

  renderKpiStrip() {
    const strip = document.getElementById('global-kpi-strip');
    const openSales = Store.ventas.filter(v => !v.enCorte);
    const shiftTotal = openSales.reduce((s, v) => s + v.total, 0);
    const avgTicket = openSales.length ? (shiftTotal / openSales.length) : 0;
    const lowStockCount = Store.productos.filter(p => p.stock <= (p.stockMin || 6)).length;
    const expiringCount = Store.productos.filter(p => (p.etiquetas || []).includes('Caduca Pronto')).length;

    strip.innerHTML = `
      <div class="kpi-cell tabular-nums">
        <span class="kpi-cell-title">Ventas Turno Actual</span>
        <span class="kpi-cell-val"><i class="ph-duotone ph-trend-up" style="color:var(--emerald-vivid)"></i> ${UI.money(shiftTotal)}</span>
      </div>
      <div class="kpi-cell tabular-nums">
        <span class="kpi-cell-title">Productos en Catálogo</span>
        <span class="kpi-cell-val"><i class="ph-duotone ph-cube" style="color:var(--indigo-accent)"></i> ${Store.productos.length}</span>
      </div>
      <div class="kpi-cell tabular-nums">
        <span class="kpi-cell-title">Ticket Promedio</span>
        <span class="kpi-cell-val"><i class="ph-duotone ph-receipt" style="color:var(--blue-primary)"></i> ${UI.money(avgTicket)}</span>
      </div>
      <div class="kpi-cell tabular-nums">
        <span class="kpi-cell-title">Alertas Stock Bajo</span>
        <span class="kpi-cell-val" style="color:${lowStockCount > 0 ? 'var(--amber-accent)' : 'inherit'}">
          <i class="ph-duotone ph-warning-circle" style="color:var(--amber-accent)"></i> ${lowStockCount}
        </span>
      </div>
      <div class="kpi-cell tabular-nums">
        <span class="kpi-cell-title">Caduca Pronto</span>
        <span class="kpi-cell-val" style="color:${expiringCount > 0 ? 'var(--red-accent)' : 'inherit'}">
          <i class="ph-duotone ph-clock-afternoon" style="color:var(--red-accent)"></i> ${expiringCount}
        </span>
      </div>
    `;
  },

  setupGlobalSearch() {
    const input = document.getElementById('global-pos-search');
    const menu = document.getElementById('global-search-dropdown');

    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      if (!q) {
        menu.classList.remove('open');
        return;
      }
      const matches = Store.productos.filter(p =>
        p.nombre.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q)
      );
      if (!matches.length) {
        menu.innerHTML = `
          <div class="ac-option" onclick="Inventory.openModal(false, '${input.value.trim()}'); document.getElementById('global-search-dropdown').classList.remove('open');">
            <span style="font-size:0.84rem; color:var(--text-secondary);">No existe en catálogo. <strong>+ Registrar "${input.value.trim()}"</strong></span>
          </div>`;
      } else {
        menu.innerHTML = matches.map(p => `
          <div class="ac-option" onclick="POS.changeItemQty('${p.id}', 1); document.getElementById('global-pos-search').value=''; document.getElementById('global-search-dropdown').classList.remove('open');">
            <div style="display:flex; align-items:center; gap:0.65rem;">
              <span style="font-size:1.3rem;">${p.imagen}</span>
              <div>
                <div style="font-weight:700; font-size:0.86rem;">${p.nombre}</div>
                <div style="font-size:0.72rem; color:var(--text-muted);">${p.codigo} • Stock: ${p.stock}</div>
              </div>
            </div>
            <strong style="color:var(--blue-primary); font-size:0.88rem;">+ ${UI.money(p.precio)}</strong>
          </div>
        `).join('');
      }
      menu.classList.add('open');
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const q = input.value.trim();
        if (!q) return;
        const exact = Store.productos.find(p => p.codigo === q) ||
                      Store.productos.find(p => p.nombre.toLowerCase().includes(q.toLowerCase()));
        if (exact) {
          POS.changeItemQty(exact.id, 1);
          input.value = '';
          menu.classList.remove('open');
        } else {
          UI.toast(`Código ${q} no registrado. Abriendo formulario...`);
          Inventory.openModal(false, q);
        }
      }
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.global-search-pill')) menu.classList.remove('open');
    });
  }
};

window.addEventListener('DOMContentLoaded', () => App.init());
