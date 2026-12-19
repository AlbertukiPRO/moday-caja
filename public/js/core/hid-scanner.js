/* ========================================================================
   ESCÁNER USB HID (GHIA GSLB1) — AUTO-AGREGADO DIRECTO A LA VENTA
   ======================================================================== */
const HidScanner = {
  buffer: '',
  lastKeyTime: 0,
  maxInterKeyMs: 85,
  minLength: 6,
  lastScanCode: '',
  lastScanAt: 0,
  enabled: true,
  initialized: false,

  init() {
    if (this.initialized) return;
    this.initialized = true;

    if (localStorage.getItem('monday_hid_gslb1_detected') === '1') {
      document.body.classList.add('hid-scanner-active');
    }

    // 1. Captura global sin depender de dónde esté el cursor
    document.addEventListener('keydown', (e) => this.onKeyDown(e), true);

    // 2. Si el cursor está en el buscador de Caja, Enter agrega directo y limpia
    const posInput = document.getElementById('pos-filter-input');
    if (posInput) {
      posInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const code = posInput.value.trim();
          if (code.length >= this.minLength) {
            e.preventDefault();
            e.stopPropagation();
            this.buffer = '';
            this.addCodeToSale(code);
          }
        }
      });
    }
  },

  markHidDetected() {
    localStorage.setItem('monday_hid_gslb1_detected', '1');
    document.body.classList.add('hid-scanner-active');
  },

  isProtectedInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const id = target.id || '';
      if (id === 'pos-filter-input' || id === 'global-pos-search' || id === 'f-prod-code') {
        return false;
      }
      const type = (target.type || 'text').toLowerCase();
      if (['checkbox', 'radio', 'button', 'submit'].includes(type)) return false;
      return true;
    }
    return !!target.isContentEditable;
  },

  onKeyDown(e) {
    if (!this.enabled) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;

    const now = performance.now();
    const delta = now - this.lastKeyTime;
    this.lastKeyTime = now;

    if (e.key === 'Enter') {
      const code = this.buffer.trim();
      this.buffer = '';

      if (code.length >= this.minLength && !this.isProtectedInput(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        this.markHidDetected();
        this.dispatchCode(code);
      }
      return;
    }

    if (e.key.length === 1) {
      if (delta > this.maxInterKeyMs && this.buffer.length > 0) {
        this.buffer = '';
      }
      this.buffer += e.key;
    }
  },

  getCatalogList() {
    if (typeof Store === 'undefined') return [];
    if (Array.isArray(Store.productos)) return Store.productos;
    if (Array.isArray(Store.products)) return Store.products;
    if (Store.state && Array.isArray(Store.state.productos)) return Store.state.productos;
    if (Store.state && Array.isArray(Store.state.products)) return Store.state.products;
    if (typeof Store.getProducts === 'function') return Store.getProducts() || [];
    return [];
  },

  dispatchCode(code) {
    const now = Date.now();
    if (code === this.lastScanCode && now - this.lastScanAt < 350) return;
    this.lastScanCode = code;
    this.lastScanAt = now;

    // Si el modal de Alta/Edición está abierto, llena el campo de código
    const prodModal = document.getElementById('modal-product-form');
    if (prodModal && prodModal.classList.contains('open')) {
      const input = document.getElementById('f-prod-code');
      if (input) {
        input.value = code;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (typeof Inventory !== 'undefined' && typeof Inventory.onBarcodeInput === 'function') {
        Inventory.onBarcodeInput(code);
      }
      return;
    }

    this.addCodeToSale(code);
  },

  addCodeToSale(code) {
    const cleanCode = String(code || '').replace(/\s+/g, '').trim();
    if (!cleanCode) return;

    // Limpiar el filtro de caja si el escáner alcanzó a escribir ahí
    const posInput = document.getElementById('pos-filter-input');
    if (posInput && posInput.value) {
      posInput.value = '';
      if (typeof POS !== 'undefined' && typeof POS.renderCatalog === 'function') {
        POS.renderCatalog();
      }
    }

    const list = this.getCatalogList();
    const prod = list.find(p => {
      const pCode = String(p.codigo || p.barcode || '').replace(/\s+/g, '').trim();
      return pCode === cleanCode || pCode.replace(/^0+/, '') === cleanCode.replace(/^0+/, '');
    });

    if (prod && typeof POS !== 'undefined' && typeof POS.changeItemQty === 'function') {
      POS.changeItemQty(prod.id, 1);
      if (typeof UI !== 'undefined' && typeof UI.toast === 'function') {
        UI.toast(`+1 ${prod.nombre}`);
      }
      return;
    }

    // Respaldo: usar el flujo nativo del escáner si existe
    if (typeof CameraScanner !== 'undefined' && typeof CameraScanner.triggerCode === 'function') {
      CameraScanner.mode = 'sale';
      CameraScanner.triggerCode(cleanCode);
      return;
    }

    if (typeof UI !== 'undefined' && typeof UI.toast === 'function') {
      UI.toast(`Código no registrado: ${cleanCode}`);
    }
  }
};

// Auto-inicialización segura al cargar el DOM
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => HidScanner.init());
} else {
  HidScanner.init();
}