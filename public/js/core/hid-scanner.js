/* ========================================================================
   ESCÁNER USB HID (GHIA GSLB1) — AUTO-FOCUS + CAMBIO AUTOMÁTICO A CAJA
   ======================================================================== */
const HidScanner = {
  buffer: '',
  lastKeyTime: 0,
  maxInterKeyMs: 150,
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

    // 1. Captura global desde cualquier pestaña
    document.addEventListener('keydown', (e) => this.onKeyDown(e), true);

    // 2. Enter directo dentro de #pos-filter-input
    const posInput = document.getElementById('pos-filter-input');
    if (posInput) {
      posInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const code = posInput.value.trim();
          if (code.length >= this.minLength) {
            e.preventDefault();
            e.stopPropagation();
            this.buffer = '';
            this.markHidDetected();
            this.addCodeToSale(code);
          }
        }
      });
    }

    // 3. Auto-focus al entrar o regresar a la pestaña de Caja
    this.setupAutoFocus();
  },

  setupAutoFocus() {
    const viewPos = document.getElementById('view-pos');

    // Observar cuando #view-pos vuelve a tener la clase "active"
    if (viewPos) {
      const observer = new MutationObserver(() => {
        if (viewPos.classList.contains('active')) {
          this.focusPosInput();
        }
      });
      observer.observe(viewPos, { attributes: true, attributeFilter: ['class'] });
    }

    // Al volver a la ventana o pestaña del navegador
    window.addEventListener('focus', () => this.focusPosInput());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.focusPosInput();
    });

    // Al hacer clic en cualquier zona vacía de Caja (sin quitar foco a otros inputs)
    document.addEventListener('click', (e) => {
      if (!viewPos || !viewPos.classList.contains('active')) return;
      if (this.hasOpenModal()) return;
      if (e.target.closest('input, textarea, select, button, a, label')) return;
      this.focusPosInput();
    });

    // Focus inicial al cargar
    setTimeout(() => this.focusPosInput(), 250);
  },

  hasOpenModal() {
    return !!document.querySelector('.modal-overlay.open');
  },

  focusPosInput() {
    const viewPos = document.getElementById('view-pos');
    const posInput = document.getElementById('pos-filter-input');
    if (!viewPos || !viewPos.classList.contains('active') || !posInput) return;
    if (this.hasOpenModal()) return;

    // No robar el foco si el cajero está escribiendo en otro campo (ej. Efectivo recibido)
    const active = document.activeElement;
    if (active && active !== document.body && active !== posInput) {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return;
    }

    posInput.focus({ preventScroll: true });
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

  switchToPosTab() {
    const viewPos = document.getElementById('view-pos');
    if (viewPos && viewPos.classList.contains('active')) return;

    if (typeof App !== 'undefined' && typeof App.navigate === 'function') {
      App.navigate('pos');
    } else {
      const posBtn = document.querySelector('[data-nav="pos"]');
      if (posBtn) posBtn.click();
    }
  },

  dispatchCode(code) {
    const now = Date.now();
    if (code === this.lastScanCode && now - this.lastScanAt < 350) return;
    this.lastScanCode = code;
    this.lastScanAt = now;

    // Si el modal de Alta/Edición está abierto, llena el código ahí sin cambiar de pestaña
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

    // En cualquier otra vista, cambiar automáticamente a Caja y agregar a la orden
    this.switchToPosTab();
    this.addCodeToSale(code);
  },

  addCodeToSale(code) {
    const cleanCode = String(code || '').replace(/\s+/g, '').trim();
    if (!cleanCode) return;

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
      setTimeout(() => this.focusPosInput(), 50);
      return;
    }

    if (typeof CameraScanner !== 'undefined' && typeof CameraScanner.triggerCode === 'function') {
      CameraScanner.mode = 'sale';
      CameraScanner.triggerCode(cleanCode);
      setTimeout(() => this.focusPosInput(), 50);
      return;
    }

    if (typeof UI !== 'undefined' && typeof UI.toast === 'function') {
      UI.toast(`Código no registrado: ${cleanCode}`);
    }
    setTimeout(() => this.focusPosInput(), 50);
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => HidScanner.init());
} else {
  HidScanner.init();
}