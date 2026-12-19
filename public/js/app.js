/* ========================================================================
   ORQUESTADOR DE LA APP Y BARRA DE KPIs "SHOPPY"
   ======================================================================== */
const App = {
  async init() {
    await StorageAPI.checkHealth();
    await this.reloadFromServer();

    document.querySelectorAll('[data-nav]').forEach(btn => {
      btn.addEventListener('click', () => this.navigate(btn.getAttribute('data-nav')));
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#f-prod-name') && !e.target.closest('#form-dict-dropdown')) {
        document.getElementById('form-dict-dropdown')?.classList.remove('open');
      }
    });

    this.setupGlobalSearch();
    this.renderKpiStrip();
    POS.renderAll();
    Inventory.render();
    Suppliers.render();
    Corte.render();
    if (typeof BackendDocs !== 'undefined') BackendDocs.init();
    if (typeof RemoteLink !== 'undefined') RemoteLink.connect();
    if (typeof HidScanner !== 'undefined') HidScanner.init();
  },

  async reloadFromServer() {
    const [productos, diccionario, proveedores, ventas, cortes] = await Promise.all([
      StorageAPI.sync('productos', 'GET'),
      StorageAPI.sync('diccionario', 'GET'),
      StorageAPI.sync('proveedores', 'GET'),
      StorageAPI.sync('ventas', 'GET'),
      StorageAPI.sync('cortes', 'GET')
    ]);
    Store.productos = Array.isArray(productos) ? productos : [];
    Store.diccionario = Array.isArray(diccionario) ? diccionario : [];
    Store.proveedores = Array.isArray(proveedores) ? proveedores : [];
    Store.ventas = Array.isArray(ventas) ? ventas : [];
    Store.cortes = Array.isArray(cortes) ? cortes : [];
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
    if (!strip) return;
    const openSales = Store.ventas.filter(v => !v.enCorte);
    const shiftTotal = openSales.reduce((s, v) => s + (Number(v.total) || 0), 0);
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
    if (!input || !menu) return;

    input.addEventListener('input', () => {
      const raw = input.value.trim();
      const q = raw.toLowerCase();
      if (!q) {
        menu.classList.remove('open');
        return;
      }

      const matches = Store.productos.filter(p =>
        p.nombre.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q)
      ).slice(0, 10);

      const safeRaw = raw.replace(/'/g, "\\'");
      if (!matches.length) {
        menu.innerHTML = `
          <div class="ac-option" onclick="Inventory.openModal(false, '${safeRaw}'); document.getElementById('global-search-dropdown').classList.remove('open');">
            <span style="font-size:0.84rem; color:var(--text-secondary);">
              No está en tu catálogo. <strong style="color:var(--blue-primary);">+ Buscar "${raw}" en API y registrar</strong>
            </span>
          </div>`;
      } else {
        menu.innerHTML = matches.map(p => `
          <div class="ac-option" onclick="POS.changeItemQty('${p.id}', 1); document.getElementById('global-pos-search').value=''; document.getElementById('global-search-dropdown').classList.remove('open');">
            <div style="display:flex; align-items:center; gap:0.65rem; min-width:0;">
              ${Inventory.renderThumbMini(p.imagen)}
              <div style="min-width:0;">
                <div style="font-weight:700; font-size:0.86rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${p.nombre}</div>
                <div style="font-size:0.72rem; color:var(--text-muted);">${p.codigo} • Stock: ${p.stock}</div>
              </div>
            </div>
            <strong style="color:var(--blue-primary); font-size:0.88rem; flex-shrink:0;">+ ${UI.money(p.precio)}</strong>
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
          UI.toast(`Buscando "${q}" en API de productos...`);
          Inventory.openModal(false, q);
          input.value = '';
          menu.classList.remove('open');
        }
      }
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.global-search-pill')) menu.classList.remove('open');
    });
  }
};

window.addEventListener('DOMContentLoaded', () => App.init());