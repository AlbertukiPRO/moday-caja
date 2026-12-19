/* ========================================================================
   MÓDULO 2: INVENTARIO POR CATEGORÍAS + AUTOCOMPLETADO API :4001
   ======================================================================== */
const Inventory = {
  _barcodeTimer: null,
  _nameTimer: null,
  _lastSuggestions: [],

  setViewMode(m) {
    Store.invViewMode = m;
    document.getElementById('btn-inv-grid').classList.toggle('active', m === 'grid');
    document.getElementById('btn-inv-list').classList.toggle('active', m === 'list');
    this.render();
  },

  renderThumbMini(img) {
    const val = String(img || '📦').trim();
    if (/^https?:\/\//i.test(val) || val.startsWith('data:image')) {
      return `<img src="${val}" alt="" loading="lazy" style="width:34px;height:34px;object-fit:contain;border-radius:8px;background:#F8FAFC;border:1px solid #E2E8F0;flex-shrink:0;" onerror="this.outerHTML='<span>📦</span>'" />`;
    }
    return `<span style="width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;font-size:1.25rem;background:#F8FAFC;border-radius:8px;flex-shrink:0;">${val || '📦'}</span>`;
  },

  updateImagePreview(val) {
    const box = document.getElementById('f-prod-img-preview');
    if (!box) return;
    box.innerHTML = this.renderThumbMini(val);
  },

  setMetaStatus(message, type = 'neutral') {
    const badge = document.getElementById('f-meta-status');
    if (!badge) return;
    if (!message) {
      badge.hidden = true;
      badge.textContent = '';
      return;
    }
    const styles = {
      loading: { bg: '#EEF4FF', fg: '#1D4ED8', icon: 'ph-spinner' },
      success: { bg: '#ECFDF5', fg: '#047857', icon: 'ph-sparkle' },
      warn: { bg: '#FFFBEB', fg: '#B45309', icon: 'ph-info' },
      neutral: { bg: '#F1F5F9', fg: '#475569', icon: 'ph-magnifying-glass' }
    };
    const st = styles[type] || styles.neutral;
    badge.hidden = false;
    badge.style.background = st.bg;
    badge.style.color = st.fg;
    badge.innerHTML = `<i class="ph-bold ${st.icon}"></i> <span>${message}</span>`;
  },

  render() {
    const out = document.getElementById('inventory-categories-output');
    if (!out) return;
    const q = (document.getElementById('inv-filter-q')?.value || '').trim().toLowerCase();
    const cat = document.getElementById('inv-filter-cat')?.value || 'ALL';
    const tag = document.getElementById('inv-filter-tag')?.value || 'ALL';

    if (!Store.productos.length) {
      out.innerHTML = `
        <div class="surface-card" style="padding:3rem 1.5rem; text-align:center;">
          <div style="font-size:2.4rem; margin-bottom:0.5rem;">📦</div>
          <h3 style="font-size:1.05rem; font-weight:800; margin-bottom:0.35rem;">Tu catálogo en el servidor está vacío</h3>
          <p style="color:var(--text-secondary); font-size:0.86rem; max-width:460px; margin:0 auto 1.2rem;">
            Escanea tu primer producto con la cámara o búscalo por nombre (ej. <em>Paketaxo</em>, <em>Coca-Cola</em>, <em>Alpura</em>) para autocompletar foto y precio sugerido en MXN desde la API.
          </p>
          <div style="display:inline-flex; gap:0.6rem; flex-wrap:wrap; justify-content:center;">
            <button class="btn-pill btn-black" onclick="Inventory.openModal(true)">
              <i class="ph-bold ph-camera"></i> Escanear Primer Producto
            </button>
            <button class="btn-pill btn-blue" onclick="Inventory.openModal(false)">
              <i class="ph-bold ph-magnifying-glass"></i> Buscar por Nombre en API
            </button>
          </div>
        </div>`;
      return;
    }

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

    const grouped = {};
    list.forEach(p => {
      const c = p.categoria || 'Abarrotes';
      if (!grouped[c]) grouped[c] = [];
      grouped[c].push(p);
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
                  <div class="spc-sub" style="color:var(--indigo-accent); font-weight:600;">Proveedor: ${p.proveedorNombre || 'General'}</div>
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
                <div style="display:flex; gap:0.35rem; align-items:center;">
                  <button class="btn-pill btn-white" style="padding:0.36rem 0.7rem; font-size:0.76rem;" onclick="Inventory.editModal('${p.id}')">
                    <i class="ph-bold ph-pencil-simple"></i> Editar
                  </button>
                  <button class="btn-pill btn-soft-red" style="padding:0.36rem 0.55rem; font-size:0.76rem;" onclick="Inventory.removeProduct('${p.id}')" title="Eliminar del catálogo">
                    <i class="ph-bold ph-trash"></i>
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
    if (!sel) return;
    if (!Store.proveedores.length) {
      sel.innerHTML = `<option value="sup-mayorista">Abarrotes Mayorista</option>`;
      return;
    }
    sel.innerHTML = Store.proveedores.map(s => `<option value="${s.id}">${s.nombre}</option>`).join('');
  },

  openModal(startScanner = false, prefillQueryOrCode = '') {
    this.fillSupplierOptions();
    document.getElementById('product-editor-form').reset();
    document.getElementById('f-prod-id').value = '';
    document.getElementById('f-prod-img').value = '📦';
    this.updateImagePreview('📦');
    this.setMetaStatus('');
    document.getElementById('prod-modal-heading').innerHTML = `<i class="ph-bold ph-package" style="color:var(--blue-primary)"></i> Agregar Producto al Catálogo`;
    document.querySelectorAll('input[name="f-tag-chk"]').forEach(c => { c.checked = false; });

    const trimmed = String(prefillQueryOrCode || '').trim();
    if (trimmed) {
      if (/^\d{6,14}$/.test(trimmed)) {
        document.getElementById('f-prod-code').value = trimmed;
        this.lookupBarcodeFromApi(trimmed);
      } else {
        document.getElementById('f-prod-name').value = trimmed;
        this.onNameInput(trimmed);
      }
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
    this.setMetaStatus(`Editando producto activo en catálogo (Stock: ${p.stock})`, 'neutral');
    document.getElementById('prod-modal-heading').innerHTML = `<i class="ph-bold ph-pencil-simple" style="color:var(--blue-primary)"></i> Editar Producto`;
    document.getElementById('f-prod-id').value = p.id;
    document.getElementById('f-prod-code').value = p.codigo;
    document.getElementById('f-prod-name').value = p.nombre;
    document.getElementById('f-prod-cat').value = p.categoria;
    if (p.proveedorId) document.getElementById('f-prod-sup').value = p.proveedorId;
    document.getElementById('f-prod-price').value = p.precio;
    document.getElementById('f-prod-cost').value = p.costo;
    document.getElementById('f-prod-stock').value = p.stock;
    document.getElementById('f-prod-minstock').value = p.stockMin || 6;
    document.getElementById('f-prod-img').value = p.imagen || '📦';
    this.updateImagePreview(p.imagen || '📦');
    document.getElementById('f-prod-exp').value = p.caducidad || '';

    document.querySelectorAll('input[name="f-tag-chk"]').forEach(c => {
      c.checked = (p.etiquetas || []).includes(c.value);
    });
    document.getElementById('modal-product-form').classList.add('open');
  },

closeModal() {
  const prodModal = document.getElementById('modal-product-form');
  if (prodModal) {
    prodModal.dataset.pausedForScan = '0';
    prodModal.classList.remove('open');
  }
  if (typeof CameraScanner !== 'undefined' && CameraScanner.isOpen() && CameraScanner.mode === 'form') {
    CameraScanner.close();
  }
  const dd = document.getElementById('form-dict-dropdown');
  if (dd) dd.classList.remove('open');
  this.setMetaStatus('');
},
  onBarcodeInput(code) {
    clearTimeout(this._barcodeTimer);
    const clean = String(code || '').trim();
    if (clean.length < 6) return;

    const existing = Store.productos.find(p => p.codigo === clean);
    if (existing && !document.getElementById('f-prod-id').value) {
      this.editModal(existing.id);
      UI.toast(`Ya existe en tu catálogo: ${existing.nombre}`);
      return;
    }

    // Dispara consulta a la API cuando tenga longitud estándar EAN-8, UPC-12 o EAN-13
    const delay = (clean.length === 8 || clean.length === 12 || clean.length === 13) ? 180 : 520;
    this._barcodeTimer = setTimeout(() => this.lookupBarcodeFromApi(clean), delay);
  },

async lookupBarcodeFromApi(clean) {
  const code = String(clean || '').trim();
  if (!code) return;

  const existingProd = Store.productos.find(p => String(p.codigo).trim() === code);
  if (existingProd && !document.getElementById('f-prod-id').value) {
    this.editModal(existingProd.id);
    UI.toast(`Producto ya existe en tu catálogo: ${existingProd.nombre}`);
    return;
  }

  // Relleno inmediato si ya está en diccionario local mientras consulta precios actualizados en API
  const localDict = Store.diccionario.find(d => String(d.codigo).trim() === code);
  if (localDict) {
    this.applyDictSuggestion(localDict);
  }

  this.setMetaStatus(`Consultando metadata y precio MXN para código ${code}...`, 'loading');
  const hit = await StorageAPI.lookupBarcode(code);

  if (hit) {
    this.applyDictSuggestion(hit);
    const fuenteTxt = Number(hit.precio) > 0
      ? `Autocompletado con precio sugerido (${UI.money(hit.precio)}) — confirma y guarda`
      : 'Nombre, categoría y foto autocompletados — ingresa tu precio de venta';
    this.setMetaStatus(fuenteTxt, 'success');
    UI.toast(`Autocompletado: ${hit.nombre}`);
    return;
  }

  if (!localDict) {
    this.setMetaStatus('Código nuevo: llena el nombre y precio; se guardará en el diccionario.', 'warn');
    const nameEl = document.getElementById('f-prod-name');
    if (nameEl) nameEl.focus();
  }
},

  onNameInput(val) {
    clearTimeout(this._nameTimer);
    const dd = document.getElementById('form-dict-dropdown');
    const q = String(val || '').trim();
    if (q.length < 2) {
      dd.classList.remove('open');
      return;
    }

    this._nameTimer = setTimeout(async () => {
      this.setMetaStatus(`Buscando "${q}" en diccionario y catálogo MX...`, 'loading');
      const matches = await StorageAPI.suggestMetadata(q);
      this._lastSuggestions = matches;

      if (!matches.length) {
        dd.classList.remove('open');
        this.setMetaStatus('Sin coincidencias externas. Puedes registrarlo manualmente.', 'neutral');
        return;
      }

      this.setMetaStatus(`${matches.length} sugerencias encontradas — selecciona una para rellenar`, 'neutral');

      dd.innerHTML = matches.map((d, idx) => `
        <div class="ac-option" onclick="Inventory.pickSuggestionByIndex(${idx})">
          <div style="display:flex; align-items:center; gap:0.65rem; min-width:0; flex:1;">
            ${this.renderThumbMini(d.imagen)}
            <div style="min-width:0; flex:1;">
              <div style="font-weight:700; font-size:0.85rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${d.nombre}</div>
              <div style="font-size:0.72rem; color:var(--text-muted);">
                ${d.codigo || 'Sin EAN'} • ${d.categoria || 'Abarrotes'} • ${d.proveedorNombre || 'Mayorista'}
              </div>
            </div>
          </div>
          <span class="shoppy-badge ${d.precio > 0 ? 'badge-mint' : 'badge-category'}" style="flex-shrink:0;">
            ${d.precio > 0 ? UI.money(d.precio) : 'Elegir'}
          </span>
        </div>
      `).join('');
      dd.classList.add('open');
    }, 260);
  },

  pickSuggestionByIndex(idx) {
    const hit = this._lastSuggestions[idx];
    if (hit) {
      this.applyDictSuggestion(hit);
      this.setMetaStatus(
        hit.precio > 0
          ? `Datos y precio de referencia (${UI.money(hit.precio)}) cargados`
          : 'Datos cargados — asigna tu precio de venta',
        'success'
      );
    }
    document.getElementById('form-dict-dropdown').classList.remove('open');
  },

  applyDictSuggestion(d) {
    if (d.nombre) document.getElementById('f-prod-name').value = d.nombre;
    if (d.codigo) document.getElementById('f-prod-code').value = d.codigo;

    if (d.categoria) {
      const catSel = document.getElementById('f-prod-cat');
      const exists = Array.from(catSel.options).some(o => o.value === d.categoria);
      if (!exists) catSel.add(new Option(d.categoria, d.categoria));
      catSel.value = d.categoria;
    }

    if (Number(d.precio) > 0) document.getElementById('f-prod-price').value = d.precio;
    if (Number(d.costo) > 0) document.getElementById('f-prod-cost').value = d.costo;

    if (d.imagen) {
      document.getElementById('f-prod-img').value = d.imagen;
      this.updateImagePreview(d.imagen);
    }

    const supSel = document.getElementById('f-prod-sup');
    if (d.proveedorId && Array.from(supSel.options).some(o => o.value === d.proveedorId)) {
      supSel.value = d.proveedorId;
    } else if (d.proveedorNombre) {
      const target = d.proveedorNombre.toLowerCase();
      const sup = Store.proveedores.find(s =>
        s.nombre.toLowerCase().includes(target) || target.includes(s.nombre.toLowerCase())
      );
      if (sup) supSel.value = sup.id;
    }

    // Enfocar precio para confirmar rápido en móvil
    const priceInput = document.getElementById('f-prod-price');
    if (priceInput) priceInput.focus();
  },

  async removeProduct(id) {
    const prod = Store.productos.find(p => p.id === id);
    if (!prod) return;
    if (!confirm(`¿Eliminar "${prod.nombre}" del catálogo activo?`)) return;

    try {
      Store.productos = await StorageAPI.deleteProduct(id);
    } catch {
      Store.productos = Store.productos.filter(p => p.id !== id);
      await StorageAPI.sync('productos', 'PUT_ALL', Store.productos);
    }

    this.render();
    POS.renderAll();
    Suppliers.render();
    App.renderKpiStrip();
    UI.toast(`"${prod.nombre}" eliminado del catálogo`);
  },

  async saveProduct(e) {
    e.preventDefault();
    const id = document.getElementById('f-prod-id').value;
    const codigo = document.getElementById('f-prod-code').value.trim();
    const nombre = document.getElementById('f-prod-name').value.trim();
    const categoria = document.getElementById('f-prod-cat').value;
    const proveedorId = document.getElementById('f-prod-sup').value;
    const supObj = Store.proveedores.find(s => s.id === proveedorId);
    const proveedorNombre = supObj ? supObj.nombre : 'Abarrotes Mayorista';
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

    await StorageAPI.sync('productos', 'POST', record);
    Store.productos = await StorageAPI.sync('productos', 'GET');
    Store.diccionario = await StorageAPI.sync('diccionario', 'GET');

    this.closeModal();
    this.render();
    POS.renderAll();
    Suppliers.render();
    App.renderKpiStrip();
    UI.toast(`"${nombre}" sincronizado en servidor (:4001)`);
  },
  // 1. Foto desde cámara/archivo comprimida a JPEG ligero
  handlePhotoCapture(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max = 320;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        document.getElementById('f-prod-image-data').value = compressed;
        document.getElementById('f-prod-preview').src = compressed;
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  },

  // 2. Auto-Tab al presionar Enter en el alta de producto
  initAutoTabForm() {
    const form = document.getElementById('modal-product-form');
    if (!form) return;
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const fields = Array.from(form.querySelectorAll('[data-autotab="1"]:not(:disabled)'));
      const idx = fields.indexOf(e.target);
      if (idx > -1 && idx < fields.length - 1) {
        e.preventDefault();
        fields[idx + 1].focus();
        if (fields[idx + 1].select) fields[idx + 1].select();
      }
    });
  },

  // 3. Filtro desde el KPI "Caduca Pronto"
  toggleExpiringKpiFilter() {
    const chk = document.getElementById('inv-filter-expiring');
    const card = document.getElementById('kpi-expiring-card');
    if (!chk) return;
    chk.checked = !chk.checked;
    card?.classList.toggle('active-filter', chk.checked);
    this.render();
  },

  toggleFiltersPanel() {
    document.getElementById('inv-filters-drawer')?.classList.toggle('open');
  },
};