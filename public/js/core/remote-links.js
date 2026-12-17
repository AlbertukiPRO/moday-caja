/* ========================================================================
   CLIENTE WEBSOCKET — ESCÁNER MÓVIL VINCULADO A CAJA ESCRITORIO (`RemoteLink`)
   ======================================================================== */
const RemoteLink = {
  ws: null,
  connected: false,
  peersConnected: 0,
  room: (localStorage.getItem('monday_ws_room') || 'CAJA-01').toUpperCase(),
  remoteScannerMode: localStorage.getItem('monday_remote_scanner_mode') === '1',
  _reconnectTimer: null,
  _manualClose: false,

  getWsUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const role = this.remoteScannerMode ? 'phone' : 'pos';
    return `${proto}//${window.location.host}/ws/?room=${encodeURIComponent(this.room)}&role=${role}`;
  },

  connect() {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    this._manualClose = false;

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      this.ws.close();
    }

    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.updateUI();
        this.send({
          event: 'room:join',
          room: this.room,
          role: this.remoteScannerMode ? 'phone' : 'pos'
        });
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.event === 'room:joined') {
            this.peersConnected = Number(msg.peersConnected) || 0;
            this.updateUI();
          } else if (msg.event === 'peer:status') {
            this.peersConnected = Number(msg.peersConnected) || 0;
            this.updateUI();
            if (msg.connected && !this.remoteScannerMode) {
              UI.toast(`Teléfono vinculado a ${this.room}`);
            }
          } else if (msg.event === 'remote:scan' && msg.code) {
            // La PC recibe el código escaneado desde el teléfono y lo agrega a la orden
            if (!this.remoteScannerMode && typeof POS !== 'undefined') {
              POS.handleRemoteScan(String(msg.code).trim());
            }
          } else if (msg.event === 'remote:cart-sync') {
            // El teléfono recibe confirmación de que la PC sumó el producto
            if (this.remoteScannerMode && typeof CameraScanner !== 'undefined') {
              CameraScanner.onRemoteAck(msg);
            }
          }
        } catch (err) {
          console.warn('[RemoteLink msg]', err);
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.peersConnected = 0;
        this.updateUI();
        if (!this._manualClose) {
          this._reconnectTimer = setTimeout(() => this.connect(), 2500);
        }
      };

      ws.onerror = () => {
        this.connected = false;
        this.updateUI();
      };
    } catch (err) {
      console.warn('[RemoteLink]', err);
    }
  },

  send(payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(payload));
    return true;
  },

  sendScanToPos(code) {
    return this.send({
      event: 'remote:scan',
      room: this.room,
      code: String(code || '').trim()
    });
  },

  syncCartToPhone(itemsCount, total, lastItemName = '') {
    this.send({
      event: 'remote:cart-sync',
      room: this.room,
      itemsCount,
      total,
      lastItemName
    });
  },

  setRoom(nextRoom) {
    const clean = String(nextRoom || 'CAJA-01').trim().toUpperCase() || 'CAJA-01';
    this.room = clean;
    localStorage.setItem('monday_ws_room', clean);
    this.connect();
    UI.toast(`Sala de vinculación: ${clean}`);
  },

  setRemoteScannerMode(enabled) {
    this.remoteScannerMode = !!enabled;
    localStorage.setItem('monday_remote_scanner_mode', this.remoteScannerMode ? '1' : '0');
    this.connect();
    if (typeof CameraScanner !== 'undefined' && CameraScanner.isOpen()) {
      CameraScanner.syncRemoteModeUI();
    }
    UI.toast(
      this.remoteScannerMode
        ? `Modo Escáner Remoto activo (${this.room}) — envía códigos a la PC`
        : `Modo Caja Local activo (${this.room})`
    );
  },

  updateUI() {
    const badge = document.getElementById('ws-link-badge');
    const roomInput = document.getElementById('ws-room-input');
    const toggleChk = document.getElementById('scanner-remote-mode-chk');

    if (roomInput && document.activeElement !== roomInput) {
      roomInput.value = this.room;
    }
    if (toggleChk) {
      toggleChk.checked = this.remoteScannerMode;
    }
    if (badge) {
      if (!this.connected) {
        badge.className = 'shoppy-badge badge-expiring';
        badge.textContent = `WS ${this.room} • Reconectando`;
      } else if (this.remoteScannerMode) {
        badge.className = 'shoppy-badge badge-category';
        badge.textContent = `Tel → PC (${this.room})`;
      } else {
        badge.className = 'shoppy-badge badge-mint';
        badge.textContent = `WS ${this.room} • ${this.peersConnected} disp.`;
      }
    }
  }
};