/* ========================================================================
   ESCÁNER USB HID (GHIA GSLB1) — AUTO-AGREGADO DIRECTO A LA VENTA
   ======================================================================== */
const HidScanner = {
  buffer: '',
  lastKeyTime: 0,
  maxInterKeyMs: 50,
  minLength: 6,
  lastScanCode: '',
  lastScanAt: 0,
  enabled: true,

  init() {
    if (localStorage.getItem('monday_hid_gslb1_detected') === '1') {
      document.body.classList.add('hid-scanner-active');
    }

    // 1. Escucha global: funciona aunque no hayas hecho clic en ningún input
    document.addEventListener('keydown', (e) => this.onKeyDown(e), true);

    // 2. Si el usuario SÍ está en #pos-filter-input, Enter agrega directo y limpia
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
      // Permitir escaneo en el buscador de caja y en el código del alta de producto
      if (id === 'pos-filter-input' || id === 'global-pos-search' || id === 'f-prod-code') {
        return false;
      }
      const type = (target.type || 'text').toLowerCase();
      if (['checkbox', 'radio', 'button', 'submit'].includes(type)) return false;
      return true; // Protege #cash-received-field, PIN, formularios, etc.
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

  dispatchCode(code) {
    // Evita doble lectura accidental del mismo código en menos de 350ms
    const now = Date.now();
    if (code === this.lastScanCode && now - this.lastScanAt < 350) return;
    this.lastScanCode = code;
    this.lastScanAt = now;

    // Si está abierto el modal de alta/edición de producto, llena el código ahí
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

    // En cualquier otra vista, agregar directo a la venta
    this.addCodeToSale(code);
  },

  addCodeToSale(code) {
    const cleanCode = String(code || '').trim();
    if (!cleanCode) return;

    // Buscar coincidencia exacta en el catálogo cargado en Store
    const list = (typeof Store !== 'undefined' && Array.isArray(Store.products))
      ? Store.products
      : [];

    const prod = list.find(p => String(p.codigo || '').trim() === cleanCode);

    // Limpiar el buscador para que no se quede filtrado en 1 solo producto
    const posInput = document.getElementById('pos-filter-input');
    if (posInput && posInput.value) {
      posInput.value = '';
      if (typeof POS !== 'undefined' && typeof POS.renderCatalog === 'function') {
        POS.renderCatalog();
      }
    }

    if (prod && typeof POS !== 'undefined' && typeof POS.changeItemQty === 'function') {
      POS.changeItemQty(prod.id, 1);
      if (typeof UI !== 'undefined' && typeof UI.toast === 'function') {
        UI.toast(`+1 ${prod.nombre}`);
      }
      return;
    }

    // Si no existe en catálogo, avisar al cajero
    if (typeof UI !== 'undefined' && typeof UI.toast === 'function') {
      UI.toast(`Código no registrado: ${cleanCode}`);
    }
  }
};