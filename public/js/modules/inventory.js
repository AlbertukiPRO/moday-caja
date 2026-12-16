/* ========================================================================
   MÓDULO 2: INVENTARIO POR CATEGORÍAS + DICCIONARIO AUTOCOMPLETABLE
   ======================================================================== */
const Inventory = {
  setViewMode(m) {
    Store.invViewMode = m;
    document.getElementById('btn-inv-grid').classList.toggle('active', m === 'grid');
    document.getElementById('btn-inv-list').classList.toggle('active', m === 'list');
    this.render();
  },

  render() {
    const out = document.getElementById('inventory-categories-output');
    const q = (document.getElementById('inv-filter-q')?.value || '').trim().toLowerCase();
    const cat = document.getElementById('inv-filter-cat')?.value || 'ALL';
    const tag = document.getElementById('inv-filter-tag')?.value || 'ALL';

    const list = Store.productos.filter(p => {
      const mQ = !q || p.nombre.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q) || (p.proveedorNombre || '').toLowerCase().includes(q);
      const mCat = cat === 'ALL' || p.categoria === cat;
      let mTag = true;
      if (tag === 'LOW_STOCK') mTag = p.stock <= (p.stockMin || 6);
      else if (tag !== 'ALL') mTag = (p.etiquetas || []).includes(tag);
      return mQ && mCat && mTag;
    });

    if (!list.length) {
      out.innerHTML = `<div class="surface-card" style="padding:2.5rem; text-align:center; color:var(--text-muted);">No hay productos que coincidan con el filtro seleccionado.</div>`;
      return;
    }

    // Agrupar ordenadamente por categoría (Frituras: Cheetos/Barcel, Bebidas: Coca-Cola/FEMSA...)
    const grouped = {};
    list.forEach(p => {
      if (!grouped[p.categoria]) grouped[p.categoria] = [];
      grouped[p.categoria].push(p);
    });

    out.innerHTML = Object.keys(grouped).sort().map(catName => `
      <div style="margin-bottom:1.5rem;">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:0.75rem;">
          <h3 style="font-size:1.05rem; font-weight:800; display:flex; align-items:center; gap:0.5rem;">
            <span class="shoppy-badge badge-category" style="font-size:0.8rem; padding:0.28rem 0.75rem;">${catName}</span>
            <span style="color:var(--text-muted); font-size:0.85rem; font-weight:600;">${grouped[catName].length} registrados</span>
          </h3>
        </div>

        <div class="${Store.invViewMode === 'grid' ? 'products-grid-view' : 'products-list-view'}">
          ${grouped[catName].map(p => `
            <div class="shoppy-product-card tabular-nums">
              <div class="spc-top">
                <div class="spc-thumb">${UI.thumb(p.imagen)}</div>
                <div class="spc-info">
                  <div class="spc-title">${p.nombre}</div>
                  <div class="spc-sub">EAN: ${p.codigo}</div>
                  <div class="spc-sub" style="color:var(--indigo-accent); font-weight:600;">Proveedor: ${p.proveedorNombre}</div>
                  <div class="spc-badges">
                    ${(p.etiquetas || []).map(t => UI.badgeHtml(t)).join('')}
                    ${p.stock <= (p.stockMin || 6) ? `<span class="shoppy-badge badge-expiring">Stock Bajo (${p.stock})</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="spc-footer">
                <div class="spc-meta-left">
                  <span class="spc-price">${UI.money(p.precio)}</span>
                  <span class="spc-stock">Costo: ${UI.money(p.costo)} • Stock: <strong>${p.stock}</strong></span>
                </div>
                <div style="display:flex; gap:0.4rem;">
                  <button class="btn-pill btn-white" style="padding:0.36rem 0.75rem; font-size:0.76rem;" onclick="Inventory.editModal('${p.id}')">
                    <i class="ph-bold ph-pencil-simple"></i> Editar
                  </button>
                  <button class="circle-step-btn plus" onclick="POS.changeItemQty('${p.id}', 1); UI.toast('Agregado a Caja')" title="Enviar a Caja">+</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  },

  fillSupplierOptions() {
    const sel = document.getElementById('f-prod-sup');
    sel.innerHTML = Store.proveedores.map(s => `<option value="${s.id}">${s.nombre}</option>`).join('');
  },

  openModal(startScanner = false, prefillBarcode = '') {
    this.fillSupplierOptions();
    document.getElementById('product-editor-form').reset();
    document.getElementById('f-prod-id').value = '';
    document.getElementById('f-prod-img').value = '📦';
    document.getElementById('prod-modal-heading').innerHTML = `<i class="ph-bold ph-package" style="color:var(--blue-primary)"></i> Agregar Producto al Catálogo`;
    document.querySelectorAll('input[name="f-tag-chk"]').forEach(c => c.checked = false);

    if (prefillBarcode) {
      document.getElementById('f-prod-code').value = prefillBarcode;
      this.onBarcodeInput(prefillBarcode);
    }

    document.getElementById('modal-product-form').classList.add('open');
    if (startScanner) {
      setTimeout(() => CameraScanner.open('form'), 180);
    }
  },

  editModal(id) {
    const p = Store.productos.find(x => x.id === id);
    if (!p) return;
    this.fillSupplierOptions();
    document.getElementById('prod-modal-heading').innerHTML = `<i class="ph-bold ph-pencil-simple" style="color:var(--blue-primary)"></i> Editar Producto`;
    document.getElementById('f-prod-id').value = p.id;
    document.getElementById('f-prod-code').value = p.codigo;
    document.getElementById('f-prod-name').value = p.nombre;
    document.getElementById('f-prod-cat').value = p.categoria;
    document.getElementById('f-prod-sup').value = p.proveedorId;
    document.getElementById('f-prod-price').value = p.precio;
    document.getElementById('f-prod-cost').value = p.costo;
    document.getElementById('f-prod-stock').value = p.stock;
    document.getElementById('f-prod-minstock').value = p.stockMin || 6;
    document.getElementById('f-prod-img').value = p.imagen || '📦';
    document.getElementById('f-prod-exp').value = p.caducidad || '';

    document.querySelectorAll('input[name="f-tag-chk"]').forEach(c => {
      c.checked = (p.etiquetas || []).includes(c.value);
    });
    document.getElementById('modal-product-form').classList.add('open');
  },

  closeModal() {
    document.getElementById('modal-product-form').classList.remove('open');
    document.getElementById('form-dict-dropdown').classList.remove('open');
  },

  onBarcodeInput(code) {
    const clean = code.trim();
    if (clean.length < 5) return;
    const existing = Store.productos.find(p => p.codigo === clean);
    if (existing && !document.getElementById('f-prod-id').value) {
      this.editModal(existing.id);
      UI.toast(`Producto ya registrado: cargando ${existing.nombre}`);
      return;
    }
    const dictHit = Store.diccionario.find(d => d.codigo === clean);
    if (dictHit) {
      this.applyDictSuggestion(dictHit);
      UI.toast(`Autocompletado desde Diccionario: ${dictHit.nombre}`);
    }
  },

  onNameInput(val) {
    const dd = document.getElementById('form-dict-dropdown');
    const q = val.trim().toLowerCase();
    if (q.length < 2) {
      dd.classList.remove('open');
      return;
    }
    const matches = Store.diccionario.filter(d => d.nombre.toLowerCase().includes(q));
    if (!matches.length) {
      dd.classList.remove('open');
      return;
    }
    dd.innerHTML = matches.map(d => `
      <div class="ac-option" onclick="Inventory.pickDictByName('${d.nombre.replace(/'/g, "\\'")}')">
        <div>
          <div style="font-weight:700; font-size:0.86rem;">${d.imagen || '📦'} ${d.nombre}</div>
          <div style="font-size:0.73rem; color:var(--text-muted);">${d.categoria} • ${d.proveedorNombre} • Sugerido: ${UI.money(d.precio)}</div>
        </div>
        <span class="shoppy-badge badge-mint">Autocompletar</span>
      </div>
    `).join('');
    dd.classList.add('open');
  },

  pickDictByName(name) {
    const hit = Store.diccionario.find(d => d.nombre === name);
    if (hit) this.applyDictSuggestion(hit);
    document.getElementById('form-dict-dropdown').classList.remove('open');
  },

  applyDictSuggestion(d) {
    document.getElementById('f-prod-name').value = d.nombre;
    if (d.codigo && !document.getElementById('f-prod-code').value) document.getElementById('f-prod-code').value = d.codigo;
    if (d.categoria) document.getElementById('f-prod-cat').value = d.categoria;
    if (d.precio) document.getElementById('f-prod-price').value = d.precio;
    if (d.costo) document.getElementById('f-prod-cost').value = d.costo;
    if (d.imagen) document.getElementById('f-prod-img').value = d.imagen;
    if (d.proveedorNombre) {
      const sup = Store.proveedores.find(s => s.nombre.toLowerCase().includes(d.proveedorNombre.toLowerCase()));
      if (sup) document.getElementById('f-prod-sup').value = sup.id;
    }
  },

  async saveProduct(e) {
    e.preventDefault();
    const id = document.getElementById('f-prod-id').value;
    const codigo = document.getElementById('f-prod-code').value.trim();
    const nombre = document.getElementById('f-prod-name').value.trim();
    const categoria = document.getElementById('f-prod-cat').value;
    const proveedorId = document.getElementById('f-prod-sup').value;
    const supObj = Store.proveedores.find(s => s.id === proveedorId);
    const proveedorNombre = supObj ? supObj.nombre : 'General';
    const precio = parseFloat(document.getElementById('f-prod-price').value) || 0;
    const costo = parseFloat(document.getElementById('f-prod-cost').value) || 0;
    const stock = parseInt(document.getElementById('f-prod-stock').value, 10) || 0;
    const stockMin = parseInt(document.getElementById('f-prod-minstock').value, 10) || 6;
    const imagen = document.getElementById('f-prod-img').value.trim() || '📦';
    const caducidad = document.getElementById('f-prod-exp').value;
    const etiquetas = Array.from(document.querySelectorAll('input[name="f-tag-chk"]:checked')).map(c => c.value);

    const record = {
      id: id || ('p-' + Date.now()),
      codigo, nombre, categoria, proveedorId, proveedorNombre,
      precio, costo, stock, stockMin, imagen, etiquetas, caducidad
    };

    if (id) {
      const i = Store.productos.findIndex(x => x.id === id);
      if (i !== -1) Store.productos[i] = record;
    } else {
      Store.productos.push(record);
    }

    // Persistir siempre en diccionario_productos.json para autocompletado futuro
    const dictEntry = { codigo, nombre, categoria, precio, costo, proveedorNombre, imagen };
    const dIdx = Store.diccionario.findIndex(d => d.nombre.toLowerCase() === nombre.toLowerCase() || d.codigo === codigo);
    if (dIdx !== -1) Store.diccionario[dIdx] = dictEntry;
    else Store.diccionario.push(dictEntry);

    await StorageAPI.sync('productos', 'PUT_ALL', Store.productos);
    await StorageAPI.sync('diccionario', 'PUT_ALL', Store.diccionario);

    this.closeModal();
    this.render();
    POS.renderAll();
    Suppliers.render();
    App.renderKpiStrip();
    UI.toast(`"${nombre}" guardado en catálogo y diccionario`);
  }
};
