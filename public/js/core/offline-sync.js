const OfflineSync = {
  QUEUE_KEY: 'monday_offline_queue_v1',
  isOffline: !navigator.onLine,

  init() {
    window.addEventListener('offline', () => this.enterOfflineMode());
    window.addEventListener('online', () => this.handleReconnect());
    if (!navigator.onLine) this.enterOfflineMode();
  },

  enterOfflineMode() {
    this.isOffline = true;
    document.body.classList.add('is-offline');
    const overlay = document.getElementById('offline-blocking-overlay');
    if (overlay) {
      overlay.classList.add('show');
      setTimeout(() => overlay.classList.remove('show'), 3500);
    }
  },

  dismissOverlay() {
    document.getElementById('offline-blocking-overlay')?.classList.remove('show');
  },

  enqueue(action) {
    const queue = JSON.parse(localStorage.getItem(this.QUEUE_KEY) || '[]');
    queue.push({ ...action, queuedAt: new Date().toISOString() });
    localStorage.setItem(this.QUEUE_KEY, JSON.stringify(queue));
  },

  async handleReconnect() {
    this.isOffline = false;
    document.body.classList.remove('is-offline');
    this.dismissOverlay();

    const queue = JSON.parse(localStorage.getItem(this.QUEUE_KEY) || '[]');
    if (queue.length === 0) {
      UI.toast('Conexión restablecida');
      return;
    }

    UI.toast(`Conexión restablecida. Sincronizando ${queue.length} registro(s)...`);
    const remaining = [];
    for (const item of queue) {
      try {
        const res = await fetch(item.url, {
          method: item.method,
          headers: { 'Content-Type': 'application/json', ...AuthRoles.getHeaders() },
          body: JSON.stringify(item.body)
        });
        if (!res.ok) remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    localStorage.setItem(this.QUEUE_KEY, JSON.stringify(remaining));
    if (remaining.length === 0) {
      UI.toast('Datos sin conexión sincronizados correctamente');
      if (typeof App !== 'undefined' && App.reloadAll) App.reloadAll();
    }
  }
};