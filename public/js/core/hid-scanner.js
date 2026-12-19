/* ========================================================================
   ESCÁNER USB HID (GHIA GSLB1) — CAPTURA GLOBAL SIN DEPENDER DEL FOCO
   ======================================================================== */
const HidScanner = {
  buffer: '',
  lastKeyTime: 0,
  maxInterKeyMs: 45,
  minLength: 6,
  enabled: true,

  init() {
    document.addEventListener('keydown', (e) => this.onKeyDown(e), true);
  },

  isTypingInField(target) {
    if (!target) return false;
    const tag = target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const type = (target.type || 'text').toLowerCase();
      if (['checkbox', 'radio', 'button', 'submit'].includes(type)) return false;
      // Permitir que el código de barras entre directo al campo de código del formulario
      if (target.id === 'f-prod-code') return false;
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

      if (code.length >= this.minLength) {
        if (!this.isTypingInField(e.target)) {
          e.preventDefault();
          e.stopPropagation();
          this.dispatchCode(code);
        }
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
    const prodModal = document.getElementById('modal-product-form');
    if (prodModal && prodModal.classList.contains('open')) {
      const input = document.getElementById('f-prod-code');
      if (input) {
        input.value = code;
        input.dispatchEvent(new Event('change'));
      }
      if (typeof Inventory !== 'undefined' && typeof Inventory.lookupBarcodeFromApi === 'function') {
        Inventory.lookupBarcodeFromApi(code);
      }
      return;
    }

    if (typeof CameraScanner !== 'undefined' && typeof CameraScanner.triggerCode === 'function') {
      CameraScanner.mode = 'sale';
      CameraScanner.triggerCode(code);
    } else if (typeof POS !== 'undefined' && typeof POS.handleRemoteScan === 'function') {
      POS.handleRemoteScan(code);
    }
  },
  markHidDetected() {
    localStorage.setItem('monday_hid_gslb1_detected', '1');
    document.body.classList.add('hid-scanner-active');
    if (typeof CameraScanner !== 'undefined' && CameraScanner.isOpen()) {
      CameraScanner.close();
    }
  },
};