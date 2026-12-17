/* ========================================================================
   MÓDULO 1: CAJA RÁPIDA (POS — SHOPPY CARDS + SELL EASE ORDER CART)
   ======================================================================== */
const POS = {
  categoryMeta: [
    { name: 'Todas', icon: 'ph-squares-four' },
    { name: 'Frituras', icon: 'ph-cookie' },
    { name: 'Bebidas', icon: 'ph-pint-glass' },
    { name: 'Lácteos', icon: 'ph-drop' },
    { name: 'Panadería', icon: 'ph-bread' },
    { name: 'Abarrotes', icon: 'ph-basket' }
  ],

  setViewMode(mode) {
    Store.posViewMode = mode;
    document.getElementById('btn-pos-grid').classList.toggle('active', mode === 'grid');
    document.getElementById('btn-pos-list').classList.toggle('active', mode === 'list');
    this.renderCatalog();
  },

  setCategory(cat) {
    Store.posCategory = cat;
    this.renderCategoriesBar();
    this.renderCatalog();
  },

  getCartQty(prodId) {
    const found = Store.cart.find(i => i.id === prodId);
    return found ? found.cantidad : 0;
  },

  changeItemQty(prodId, delta) {
    const prod = Store.productos.find(p => p.id === prodId);
    const existingIdx = Store.cart.findIndex(i => i.id === prodId);

    // Si es concepto libre (manual)
    if (!prod && existingIdx !== -1) {
      Store.cart[existingIdx].cantidad += delta;
      if (Store.cart[existingIdx].cantidad <= 0) Store.cart.splice(existingIdx, 1);
      this.renderAll();
      return;
    }

    if (!prod) return;

    if (existingIdx === -1 && delta > 0) {
      if (prod.stock <= 0) {
        UI.toast(`Sin stock disponible de ${prod.nombre}`);
        return;
      }
      Store.cart.push({
        id: prod.id,
        codigo: prod.codigo,
        nombre: prod.nombre,
        precio: prod.precio,
        imagen: prod.imagen,
        cantidad: 1,
        esManual: false
      });
      UI.beep();
    } else if (existingIdx !== -1) {
      const nextQty = Store.cart[existingIdx].cantidad + delta;
      if (nextQty <= 0) {
        Store.cart.splice(existingIdx, 1);
      } else if (nextQty > prod.stock) {
        UI.toast(`Stock máximo disponible: ${prod.stock} uds`);
        return;
      } else {
        Store.cart[existingIdx].cantidad = nextQty;
        if (delta > 0) UI.beep();
      }
    }

    this.renderAll();
  },

  openManualSaleModal() {
    document.getElementById('m-sale-concept').value = '';
    document.getElementById('m-sale-price').value = '';
    document.getElementById('m-sale-qty').value = '1';
    document.getElementById('modal-manual-sale').classList.add('open');
  },

  submitManualSale(e) {
    e.preventDefault();
    const nombre = document.getElementById('m-sale-concept').value.trim();
    const precio = parseFloat(document.getElementById('m-sale-price').value) || 0;
    const cantidad = parseInt(document.getElementById('m-sale-qty').value, 10) || 1;
    if (!nombre || precio <= 0) return;

    Store.cart.push({
      id: 'manual-' + Date.now(),
      codigo: 'MANUAL',
      nombre,
      precio,
      imagen: '🏷️',
      cantidad,
      esManual: true
    });
    document.getElementById('modal-manual-sale').classList.remove('open');
    UI.beep();
    this.renderAll();
  },

  clearCart() {
    Store.cart = [];
    document.getElementById('cash-received-field').value = '';
    this.renderAll();
  },

  getTotal() {
    return Store.cart.reduce((sum, i) => sum + i.precio * i.cantidad, 0);
  },

  setPaymentMethod(m) {
    Store.paymentMethod = m;
    document.getElementById('pay-opt-cash').classList.toggle('active', m === 'Efectivo');
    document.getElementById('pay-opt-card').classList.toggle('active', m !== 'Efectivo');
    document.getElementById('cash-payment-controls').style.display = m === 'Efectivo' ? 'flex' : 'none';
    this.updateChangeDisplay();
  },

  setQuickCash(val) {
    const total = this.getTotal();
    document.getElementById('cash-received-field').value = val === 'exact' ? total.toFixed(2) : val;
    this.updateChangeDisplay();
  },

  updateChangeDisplay() {
    const total = this.getTotal();
    const btn = document.getElementById('btn-submit-sale');
    const box = document.getElementById('change-box-callout');
    const lbl = document.getElementById('change-label-txt');
    const valEl = document.getElementById('change-value-txt');

    if (!Store.cart.length) {
      box.classList.remove('missing');
      lbl.textContent = 'Cambio a entregar';
      valEl.textContent = '$0.00';
      btn.disabled = true;
      return;
    }

    if (Store.paymentMethod !== 'Efectivo') {
      btn.disabled = false;
      return;
    }

    const received = parseFloat(document.getElementById('cash-received-field').value);
    if (isNaN(received) || received < total) {
      const diff = isNaN(received) ? total : (total - received);
      box.classList.add('missing');
      lbl.textContent = 'Falta por cubrir';
      valEl.textContent = UI.money(diff);
      btn.disabled = true;
    } else {
      box.classList.remove('missing');
      lbl.textContent = 'Cambio a entregar';
      valEl.textContent = UI.money(received - total);
      btn.disabled = false;
    }
  },

  toggleMobileDrawer(open) {
    const drawer = document.getElementById('order-cart-drawer');
    const closeBtn = document.getElementById('btn-close-mobile-drawer');
    if (window.innerWidth <= 960) {
      drawer.classList.toggle('drawer-open', open);
      closeBtn.style.display = open ? 'flex' : 'none';
    } else {
      closeBtn.style.display = 'none';
    }
  },

  renderAll() {
    document.getElementById('cart-folio-tag').textContent = `#V-${1001 + Store.ventas.length}`;
    this.renderCategoriesBar();
    this.renderCatalog();
    this.renderOrderCart();
  },

  renderCategoriesBar() {
    const bar = document.getElementById('pos-categories-bar');
    bar.innerHTML = this.categoryMeta.map(c => {
      const count = c.name === 'Todas'
        ? Store.productos.length
        : Store.productos.filter(p => p.categoria === c.name).length;
      return `
        <div class="cat-card-pill ${Store.posCategory === c.name ? 'active' : ''}" onclick="POS.setCategory('${c.name}')">
          <div class="cat-card-ico"><i class="ph-bold ${c.icon}"></i></div>
          <div class="cat-card-meta">
            <strong>${c.name}</strong>
            <small>${count} Productos</small>
          </div>
        </div>
      `;
    }).join('');
  },

  renderCatalog() {
    const rawQ = (document.getElementById('pos-filter-input')?.value || '').trim();
    const q = rawQ.toLowerCase();
    const filtered = Store.productos.filter(p => {
      const matchCat = Store.posCategory === 'Todas' || p.categoria === Store.posCategory;
      const matchQ = !q || p.nombre.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q) || (p.proveedorNombre || '').toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    document.getElementById('pos-prod-counter').textContent = `(${filtered.length})`;
    const container = document.getElementById('pos-catalog-container');
    container.className = Store.posViewMode === 'grid' ? 'products-grid-view' : 'products-list-view';

    if (!filtered.length) {
      const safeQ = rawQ.replace(/'/g, "\\'");
      container.innerHTML = `
        <div class="pos-empty-catalog">
          <div style="font-size:2.1rem; margin-bottom:0.45rem;">🛒</div>
          <div style="font-weight:800; font-size:0.98rem; color:var(--text-primary); margin-bottom:0.3rem;">
            ${rawQ ? `No tienes "${rawQ}" en tu catálogo todavía` : 'Aún no hay productos registrados en esta categoría'}
          </div>
          <div style="font-size:0.82rem; color:var(--text-secondary); max-width:420px; margin:0 auto 1rem;">
            Escanea su código de barras o búscalo en el API para autocompletar foto, categoría y precio sugerido en MXN.
          </div>
          <div style="display:inline-flex; gap:0.55rem; flex-wrap:wrap; justify-content:center;">
            <button class="btn-pill btn-black" onclick="Inventory.openModal(true)">
              <i class="ph-bold ph-camera"></i> Escanear Mercancía
            </button>
            <button class="btn-pill btn-blue" onclick="Inventory.openModal(false, '${safeQ}')">
              <i class="ph-bold ph-magnifying-glass-plus"></i> ${rawQ ? `Buscar "${rawQ}" en API` : 'Registrar con API'}
            </button>
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(p => {
      const qtyInCart = this.getCartQty(p.id);
      return `
        <div class="shoppy-product-card tabular-nums">
          <div class="spc-top">
            <div class="spc-thumb">${UI.thumb(p.imagen)}</div>
            <div class="spc-info">
              <div class="spc-title">${p.nombre}</div>
              <div class="spc-sub">${p.codigo} • ${p.proveedorNombre || 'General'}</div>
              <div class="spc-badges">
                <span class="shoppy-badge badge-category">${p.categoria}</span>
                ${(p.etiquetas || []).map(t => UI.badgeHtml(t)).join('')}
              </div>
            </div>
          </div>

          <div class="spc-footer">
            <div class="spc-meta-left">
              <span class="spc-price"><i class="ph-bold ph-tag" style="color:var(--text-muted); font-size:0.85rem;"></i> ${UI.money(p.precio)}</span>
              <span class="spc-stock" style="color:${p.stock <= (p.stockMin || 6) ? 'var(--red-accent)' : 'var(--text-secondary)'}">
                <i class="ph ph-cube"></i> ${p.stock}
              </span>
            </div>

            <div class="sellease-stepper">
              <button class="circle-step-btn minus ${qtyInCart > 0 ? 'has-qty' : ''}" onclick="POS.changeItemQty('${p.id}', -1)">−</button>
              <span class="stepper-count">${qtyInCart}</span>
              <button class="circle-step-btn plus" onclick="POS.changeItemQty('${p.id}', 1)">+</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  },

  renderOrderCart() {
    const listEl = document.getElementById('cart-items-list');
    const totalUnits = Store.cart.reduce((s, i) => s + i.cantidad, 0);
    const totalMoney = this.getTotal();

    document.getElementById('cart-qty-summary').textContent = `(${totalUnits} arts.)`;
    document.getElementById('cart-total-display').textContent = UI.money(totalMoney);

    // Actualizar FAB móvil
    const fab = document.getElementById('mobile-cart-fab');
    fab.classList.toggle('visible', Store.cart.length > 0);
    document.getElementById('mob-fab-items').textContent = `${totalUnits} art. en orden`;
    document.getElementById('mob-fab-total').textContent = `${UI.money(totalMoney)} • Cobrar →`;

    if (!Store.cart.length) {
      listEl.innerHTML = `
        <div class="order-empty-state">
          <div class="empty-bubble"><i class="ph-duotone ph-shopping-bag-open"></i></div>
          <div style="font-weight:700; color:var(--text-secondary); font-size:0.88rem;">Orden sin productos</div>
          <div style="font-size:0.76rem; margin-top:2px;">Pulsa el botón azul <strong>+</strong> o escanea un código de barras.</div>
        </div>`;
      this.updateChangeDisplay();
      if (typeof RemoteLink !== 'undefined' && !RemoteLink.remoteScannerMode) {
        const lastItem = Store.cart[Store.cart.length - 1];
        RemoteLink.syncCartToPhone(totalUnits, totalMoney, lastItem ? `${lastItem.nombre} x${lastItem.cantidad}` : '');
      }
      return;
    }

    listEl.innerHTML = Store.cart.map(item => `
      <div class="order-item-row tabular-nums">
        <div class="oir-left">
          <div class="oir-avatar">${UI.thumb(item.imagen)}</div>
          <div style="min-width:0;">
            <div class="oir-name">${item.nombre}</div>
            <div class="oir-meta">${item.codigo} • ${UI.money(item.precio)} c/u</div>
          </div>
        </div>
        <div class="oir-right">
          <span class="oir-subtotal">${UI.money(item.precio * item.cantidad)}</span>
          <div class="sellease-stepper">
            <button class="circle-step-btn minus has-qty" style="width:24px;height:24px;font-size:0.8rem;" onclick="POS.changeItemQty('${item.id}', -1)">−</button>
            <span class="stepper-count" style="font-size:0.8rem;">${item.cantidad}</span>
            <button class="circle-step-btn plus" style="width:24px;height:24px;font-size:0.8rem;" onclick="POS.changeItemQty('${item.id}', 1)">+</button>
          </div>
        </div>
      </div>
    `).join('');

    this.updateChangeDisplay();
  },

  async completeSale() {
    if (!Store.cart.length) return;
    const total = this.getTotal();
    const recibido = Store.paymentMethod === 'Efectivo'
      ? parseFloat(document.getElementById('cash-received-field').value)
      : total;

    if (Store.paymentMethod === 'Efectivo' && (isNaN(recibido) || recibido < total)) return;

    const venta = {
      folio: `V-${1001 + Store.ventas.length}`,
      fecha: new Date().toISOString(),
      metodoPago: Store.paymentMethod,
      total,
      recibido,
      cambio: Store.paymentMethod === 'Efectivo' ? (recibido - total) : 0,
      enCorte: false,
      items: Store.cart.map(i => ({
        id: i.id,
        codigo: i.codigo,
        nombre: i.nombre,
        precio: i.precio,
        cantidad: i.cantidad,
        subtotal: i.precio * i.cantidad
      }))
    };

    // Descontar existencias
    Store.cart.forEach(item => {
      if (!item.esManual) {
        const p = Store.productos.find(x => x.id === item.id);
        if (p) p.stock = Math.max(0, p.stock - item.cantidad);
      }
    });

    Store.ventas.push(venta);
    await StorageAPI.sync('productos', 'PUT_ALL', Store.productos);
    await StorageAPI.sync('ventas', 'POST', venta);

    this.clearCart();
    this.toggleMobileDrawer(false);
    App.renderKpiStrip();
    Suppliers.refreshBadge();
    ThermalPrinter.printSale(venta);
    UI.toast(`Venta ${venta.folio} cobrada y guardada en ventas.json`);
  },

  handleRemoteScan(code) {
    const clean = String(code || '').trim();
    if (!clean) return;
    const found = Store.productos.find(p => String(p.codigo).trim() === clean);
    if (!found) {
      UI.toast(`Escaneo remoto (${clean}) no está en el catálogo`);
      return;
    }
    const before = this.getCartQty(found.id);
    this.changeItemQty(found.id, 1);
    const after = this.getCartQty(found.id);
    if (after > before) {
      UI.toast(`Tel → Caja: ${found.nombre} (x${after})`);
    }
  },
};
