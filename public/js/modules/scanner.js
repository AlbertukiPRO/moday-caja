/* ========================================================================
   ESCÁNER DE CÁMARA (`CameraScanner`)
   - Usa la cámara del dispositivo vía getUserMedia (requiere HTTPS o localhost).
   - Motor 1: BarcodeDetector nativo (Chrome/Edge Android, Chrome desktop, macOS).
   - Motor 2: ZXing (vendor/zxing-library.min.js) para iOS Safari, Firefox, etc.
   - Cambio de cámara, linterna, escaneo continuo, anti-duplicados y entrada manual.
   ======================================================================== */
const CameraScanner = {
  // Estado
  stream: null,
  track: null,
  devices: [],
  deviceId: null,
  mode: 'sale',            // 'sale' | 'form'
  continuous: true,        // solo aplica en modo 'sale'
  engine: null,            // 'native' | 'zxing'
  detector: null,
  zxingReader: null,
  canvas: null,
  ctx: null,
  loopTimer: null,
  running: false,
  torchOn: false,
  lastCode: '',
  lastCodeAt: 0,
  sessionCount: 0,
  startToken: 0,
  _zxingPromise: null,

  // Configuración
  SCAN_INTERVAL_MS: 220,
  DUPLICATE_WINDOW_MS: 1500,
  MAX_DECODE_WIDTH: 800,
  ZXING_SRC: 'vendor/zxing-library.min.js',
  PREF_CONTINUOUS_KEY: 'monday_scanner_continuous',
  FORMATS: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'],

  /* ---------- Utilidades ---------- */
  el(id) { return document.getElementById(id); },

  isOpen() {
    const modal = this.el('modal-camera-scanner');
    return !!modal && modal.classList.contains('open');
  },

  esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  },

async open(mode = 'sale') {
    this.mode = mode;
    this.deviceId = null;
    this.sessionCount = 0;
    this.lastCode = '';
    this.lastCodeAt = 0;
    this.continuous = mode === 'sale' && localStorage.getItem(this.PREF_CONTINUOUS_KEY) !== '0';

    const manualEl = this.el('scanner-manual-code');
    if (manualEl) manualEl.value = '';

    this.el('scanner-title-heading').textContent =
      mode === 'sale' ? 'Escanear Producto para Venta' : 'Escanear Código para Nuevo Producto';
    this.el('scanner-continuous').checked = this.continuous;
    this.el('scanner-continuous-wrap').style.display = mode === 'sale' ? 'flex' : 'none';
    this.renderLastScan(null);
    this.hideOverlay();

    // Si estamos escaneando para el formulario, ocultamos temporalmente el formulario
    // para que nunca quede encima de la cámara ni estorbe al cerrarlo
    const prodModal = this.el('modal-product-form');
    if (mode === 'form' && prodModal) {
      prodModal.dataset.pausedForScan = prodModal.classList.contains('open') ? '1' : '0';
      prodModal.classList.remove('open');
    }

    this.el('modal-camera-scanner').classList.add('open');
    await this.startCamera();
  },

  close() {
    this.startToken++;
    this.stopCamera();
    this.el('modal-camera-scanner').classList.remove('open');

    // Si se cerró el escáner mientras estaba en pausa por el formulario, restaurar el formulario
    const prodModal = this.el('modal-product-form');
    if (this.mode === 'form' && prodModal && prodModal.dataset.pausedForScan === '1') {
      prodModal.dataset.pausedForScan = '0';
      prodModal.classList.add('open');
    }
  },

  /** Cierra el escáner y, en móvil, abre el panel de la orden. */
  finish() {
    const hadItems = this.sessionCount > 0;
    this.close();
    if (hadItems) {
      POS.toggleMobileDrawer(true);
      UI.toast(`${this.sessionCount} escaneo(s) agregados a la orden`);
    }
  },

  async retry() {
    this.hideOverlay();
    await this.startCamera();
  },

  setContinuous(value) {
    this.continuous = !!value;
    localStorage.setItem(this.PREF_CONTINUOUS_KEY, value ? '1' : '0');
  },

  /* ---------- Cámara ---------- */
  async startCamera() {
    const token = ++this.startToken;
    this.stopCamera();
    this.hideOverlay();
    this.setStatus('Iniciando cámara...', 'loading');
    this.setSubtitle('Permite el acceso a la cámara cuando el navegador lo solicite.');

    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.showFallback('La cámara requiere una conexión segura (HTTPS) o localhost. Mientras tanto, usa el código manual.', false);
      return;
    }

    try {
      const video = { width: { ideal: 1280 }, height: { ideal: 720 } };
      if (this.deviceId) video.deviceId = { exact: this.deviceId };
      else video.facingMode = { ideal: 'environment' };

      const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });

      // Si el usuario cerró el modal o se pidió otro arranque mientras esperábamos
      if (token !== this.startToken || !this.isOpen()) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }

      this.stream = stream;
      this.track = stream.getVideoTracks()[0];

      const videoEl = this.el('scanner-video-el');
      videoEl.srcObject = stream;
      await videoEl.play();

      const settings = this.track.getSettings ? this.track.getSettings() : {};
      videoEl.classList.toggle('mirrored', settings.facingMode === 'user');

      await this.enableContinuousFocus();
      await this.refreshDevices(settings.deviceId);
      this.setupTorch();
      await this.initEngine();

      if (token !== this.startToken || !this.isOpen()) return;

      this.setStatus('Cámara activa', 'ok');
      this.setSubtitle('Centra el código de barras dentro del marco.');
      this.startLoop();
    } catch (err) {
      if (token !== this.startToken) return;
      this.handleError(err);
    }
  },

  stopCamera() {
    this.stopLoop();
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
    }
    this.stream = null;
    this.track = null;
    this.torchOn = false;
    const videoEl = this.el('scanner-video-el');
    if (videoEl) videoEl.srcObject = null;
    this.updateToolButtons(false);
  },

  async enableContinuousFocus() {
    try {
      const caps = this.track.getCapabilities ? this.track.getCapabilities() : {};
      if (caps.focusMode && caps.focusMode.includes('continuous')) {
        await this.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
      }
    } catch (e) { /* no crítico */ }
  },

  async refreshDevices(activeId) {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      this.devices = all.filter(d => d.kind === 'videoinput');
      if (activeId) this.currentDeviceId = activeId;
    } catch (e) {
      this.devices = [];
    }
    this.updateToolButtons(true);
  },

  async switchCamera() {
    if (this.devices.length < 2) return;
    const idx = this.devices.findIndex(d => d.deviceId === this.currentDeviceId);
    const next = this.devices[(idx + 1) % this.devices.length];
    this.deviceId = next.deviceId;
    await this.startCamera();
  },

  setupTorch() {
    this.torchSupported = false;
    try {
      const caps = this.track.getCapabilities ? this.track.getCapabilities() : {};
      this.torchSupported = !!caps.torch;
    } catch (e) {}
    this.updateToolButtons(true);
  },

  async toggleTorch() {
    if (!this.track || !this.torchSupported) return;
    try {
      this.torchOn = !this.torchOn;
      await this.track.applyConstraints({ advanced: [{ torch: this.torchOn }] });
    } catch (e) {
      this.torchOn = false;
      UI.toast('Este dispositivo no permite controlar la linterna');
    }
    this.updateToolButtons(true);
  },

  updateToolButtons(cameraReady) {
    const torchBtn = this.el('scanner-btn-torch');
    const switchBtn = this.el('scanner-btn-switch');
    if (!torchBtn || !switchBtn) return;
    torchBtn.hidden = !(cameraReady && this.torchSupported);
    torchBtn.classList.toggle('on', this.torchOn);
    switchBtn.hidden = !(cameraReady && this.devices.length > 1);
  },

  /* ---------- Motores de detección ---------- */
  async initEngine() {
    if (this.engine) return;

    if ('BarcodeDetector' in window) {
      try {
        const supported = await BarcodeDetector.getSupportedFormats();
        const formats = this.FORMATS.filter(f => supported.includes(f));
        if (formats.length) {
          this.detector = new BarcodeDetector({ formats });
          this.engine = 'native';
          return;
        }
      } catch (e) { /* cae a ZXing */ }
    }

    await this.loadZXing();
    const Z = window.ZXing;
    const hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [
      Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8,
      Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E,
      Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39,
      Z.BarcodeFormat.ITF, Z.BarcodeFormat.QR_CODE
    ]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    this.zxingReader = new Z.MultiFormatReader();
    this.zxingReader.setHints(hints);
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.engine = 'zxing';
  },

  loadZXing() {
    if (window.ZXing) return Promise.resolve();
    if (this._zxingPromise) return this._zxingPromise;
    this._zxingPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = this.ZXING_SRC;
      s.onload = () => (window.ZXing ? resolve() : reject(new Error('ZXING_MISSING')));
      s.onerror = () => { this._zxingPromise = null; reject(new Error('ZXING_LOAD')); };
      document.head.appendChild(s);
    });
    return this._zxingPromise;
  },

  async detectFrame(video) {
    if (this.engine === 'native') {
      const codes = await this.detector.detect(video);
      return codes && codes.length ? codes[0].rawValue : null;
    }

    // ZXing: recorte central escalado para no saturar la CPU del teléfono
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;

    const sw = Math.floor(vw * 0.9);
    const sh = Math.floor(vh * 0.6);
    const sx = Math.floor((vw - sw) / 2);
    const sy = Math.floor((vh - sh) / 2);
    const scale = Math.min(1, this.MAX_DECODE_WIDTH / sw);
    this.canvas.width = Math.floor(sw * scale);
    this.canvas.height = Math.floor(sh * scale);
    this.ctx.drawImage(video, sx, sy, sw, sh, 0, 0, this.canvas.width, this.canvas.height);

    const Z = window.ZXing;
    try {
      const lum = new Z.HTMLCanvasElementLuminanceSource(this.canvas);
      const bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(lum));
      return this.zxingReader.decodeWithState(bitmap).getText();
    } catch (e) {
      return null; // NotFoundException y similares: no hay código en este frame
    }
  },

  startLoop() {
    this.stopLoop();
    this.running = true;
    const video = this.el('scanner-video-el');

    const tick = async () => {
      if (!this.running) return;
      const t0 = performance.now();
      try {
        if (video.readyState >= 2) {
          const code = await this.detectFrame(video);
          if (code && this.running) this.handleDetected(code);
        }
      } catch (e) { /* frame fallido, continuar */ }
      if (!this.running) return;
      const wait = Math.max(60, this.SCAN_INTERVAL_MS - (performance.now() - t0));
      this.loopTimer = setTimeout(tick, wait);
    };
    tick();
  },

  stopLoop() {
    this.running = false;
    if (this.loopTimer) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
  },

  /* ---------- Resultado ---------- */
  handleDetected(code) {
    const now = Date.now();
    if (code === this.lastCode && now - this.lastCodeAt < this.DUPLICATE_WINDOW_MS) {
      this.lastCodeAt = now;   // sigue frente a la cámara: no repetir
      return;
    }
    this.lastCode = code;
    this.lastCodeAt = now;
    this.triggerCode(code);
  },

  /** Punto de entrada común: cámara, código manual, pistola láser o chips de demo. */
  triggerCode(rawCode) {
    const code = (rawCode || '').trim();
    if (!code) return;

    UI.beep(1180);
    if (navigator.vibrate) navigator.vibrate(60);
    this.flash();

    // Modo Escáner Remoto desde el teléfono hacia la caja de la computadora
    if (this.mode === 'sale' && typeof RemoteLink !== 'undefined' && RemoteLink.remoteScannerMode) {
      const sent = RemoteLink.sendScanToPos(code);
      if (!sent) {
        UI.toast('WebSocket desconectado: verifica la sala y conexión');
        return;
      }
      if (this.continuous) {
        const box = this.el('scanner-last-scan');
        if (box) {
          box.hidden = false;
          box.classList.remove('warn');
          box.innerHTML = `
            <div class="scanner-last-info">
              <strong>Código enviado: ${this.esc(code)}</strong>
              <span>Esperando confirmación de la caja en PC...</span>
            </div>
          `;
        }
        const manual = this.el('scanner-manual-code');
        if (manual) manual.value = '';
      } else {
        this.close();
        UI.toast(`Código ${code} enviado a la caja`);
      }
      return;
    }

if (this.mode === 'form') {
      // Marcar que ya no debe reabrirse por pausa, sino pasar directo al formulario con datos
      const prodModal = this.el('modal-product-form');
      if (prodModal) prodModal.dataset.pausedForScan = '0';

      this.startToken++;
      this.stopCamera();
      this.el('modal-camera-scanner').classList.remove('open');

      if (prodModal) prodModal.classList.add('open');
      const codeInput = this.el('f-prod-code');
      if (codeInput) {
        codeInput.value = code;
        codeInput.dispatchEvent(new Event('change'));
      }

      if (typeof Inventory !== 'undefined' && typeof Inventory.lookupBarcodeFromApi === 'function') {
        Inventory.lookupBarcodeFromApi(code);
      }
      UI.toast(`Código ${code} escaneado — autocompletando datos...`);
      return;
    }

    const found = Store.productos.find(p => p.codigo === code);
    if (!found) {
      this.close();
      UI.toast(`Código nuevo ${code}: completando desde diccionario...`);
      Inventory.openModal(false, code);
      return;
    }

    const before = POS.getCartQty(found.id);
    POS.changeItemQty(found.id, 1);
    const after = POS.getCartQty(found.id);
    const added = after > before;
    if (added) this.sessionCount++;

    if (this.continuous) {
      this.renderLastScan({ producto: found, cantidad: after, agregado: added });
      const manual = this.el('scanner-manual-code');
      if (manual) manual.value = '';
    } else {
      this.close();
      if (added) UI.toast(`Escaneado: ${found.nombre} (${UI.money(found.precio)})`);
    }
  },

  /* ---------- Interfaz ---------- */
  renderLastScan(info) {
    const box = this.el('scanner-last-scan');
    if (!info) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const p = info.producto;
    const subtotal = UI.money(p.precio * info.cantidad);
    const detail = info.agregado
      ? `x${info.cantidad} en la orden · ${subtotal}`
      : 'Sin stock suficiente, no se agregó';
    box.hidden = false;
    box.classList.toggle('warn', !info.agregado);
    box.innerHTML = `
      <div class="scanner-last-thumb">${UI.thumb(p.imagen)}</div>
      <div class="scanner-last-info">
        <strong>${this.esc(p.nombre)}</strong>
        <span>${this.esc(detail)}</span>
      </div>
      <button class="btn-pill btn-mint scanner-last-btn" onclick="CameraScanner.finish()">
        Ver orden (${this.sessionCount})
      </button>
    `;
  },

  flash() {
    const f = this.el('scanner-flash');
    if (!f) return;
    f.classList.remove('go');
    void f.offsetWidth;        // reinicia la animación
    f.classList.add('go');
  },

  setStatus(text, kind) {
    const pill = this.el('scanner-pill-badge');
    const icons = {
      ok: 'ph-check-circle', loading: 'ph-circle-notch', warn: 'ph-warning', err: 'ph-camera-slash'
    };
    pill.className = `scanner-confirmed-pill ${kind || ''}`;
    pill.innerHTML = `<i class="ph-bold ${icons[kind] || 'ph-lightning'}"></i> ${this.esc(text)}`;
  },

  setSubtitle(text) {
    this.el('scanner-status-subtitle').textContent = text;
  },

  showOverlay(message, canRetry) {
    this.el('scanner-overlay-text').textContent = message;
    this.el('scanner-overlay-retry').style.display = canRetry ? 'inline-flex' : 'none';
    this.el('scanner-overlay-msg').hidden = false;
  },

  hideOverlay() {
    const o = this.el('scanner-overlay-msg');
    if (o) o.hidden = true;
  },

  showFallback(message, canRetry) {
    this.setStatus('Sin cámara', 'err');
    this.setSubtitle('Puedes escribir el código o usar un lector USB / Bluetooth.');
    this.showOverlay(message, canRetry);
    this.updateToolButtons(false);
  },

  handleError(err) {
    const name = (err && err.name) || '';
    const msg = (err && err.message) || '';

    // El dispositivo guardado ya no existe: reintentar con la cámara trasera por defecto
    if (name === 'OverconstrainedError' && this.deviceId) {
      this.deviceId = null;
      this.startCamera();
      return;
    }

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      this.showFallback('Permiso de cámara denegado. Actívalo desde el candado junto a la dirección del sitio y pulsa Reintentar.', true);
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      this.showFallback('No se encontró ninguna cámara en este dispositivo.', false);
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      this.showFallback('La cámara está siendo usada por otra aplicación. Ciérrala y pulsa Reintentar.', true);
    } else if (msg === 'ZXING_LOAD' || msg === 'ZXING_MISSING') {
      this.showFallback('No se pudo cargar el lector de códigos (vendor/zxing-library.min.js). Revisa que el archivo exista en tu proyecto.', true);
    } else {
      this.showFallback('No se pudo iniciar la cámara. Pulsa Reintentar o usa el código manual.', true);
    }
    this.stopCamera();
  },

  /* ---------- Eventos globales ---------- */
  bindGlobalEvents() {
    // Liberar la cámara si la pestaña pasa a segundo plano y retomarla al volver
    document.addEventListener('visibilitychange', () => {
      if (!this.isOpen()) return;
      if (document.hidden) this.stopCamera();
      else this.startCamera();
    });
    window.addEventListener('pagehide', () => this.stopCamera());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen()) this.close();
    });
  },
  syncRemoteModeUI() {
    const chk = this.el('scanner-remote-mode-chk');
    const roomInp = this.el('ws-room-input');
    if (chk && typeof RemoteLink !== 'undefined') chk.checked = RemoteLink.remoteScannerMode;
    if (roomInp && typeof RemoteLink !== 'undefined' && document.activeElement !== roomInp) {
      roomInp.value = RemoteLink.room;
    }
    if (this.isOpen() && this.mode === 'sale') {
      const isRemote = typeof RemoteLink !== 'undefined' && RemoteLink.remoteScannerMode;
      this.el('scanner-title-heading').textContent = isRemote
        ? `Escáner Remoto → PC (${RemoteLink.room})`
        : 'Escanear Producto para Venta';
    }
  },

  onRemoteAck(msg) {
    if (!this.isOpen() || this.mode !== 'sale') return;
    this.sessionCount = Number(msg.itemsCount) || this.sessionCount;
    const box = this.el('scanner-last-scan');
    if (!box) return;
    box.hidden = false;
    box.classList.remove('warn');
    box.innerHTML = `
      <div class="scanner-last-info">
        <strong>Enviado a la PC (${this.esc(msg.room || '')})</strong>
        <span>${this.esc(msg.lastItemName || 'Producto agregado')} · Total orden: ${UI.money(msg.total || 0)}</span>
      </div>
      <span class="shoppy-badge badge-mint">${this.esc(String(msg.itemsCount || 0))} arts.</span>
    `;
  },
};

CameraScanner.bindGlobalEvents();
